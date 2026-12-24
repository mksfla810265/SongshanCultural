import type { Db } from '../utils/db'
import type { ValidationErrors } from '../utils/errors'
import { isRecord } from '../utils/input'
import { parseTaipei, taipeiDate } from '../utils/taipeiTime'
import { isBlank, isUnset, list, text } from '../utils/values'
import { isNumeric } from '../utils/validation'
import { canonicalVenueId, normalizeVenueIds, venueName } from '../utils/venueCatalog'
import { isFirePlanExempt, venueIdsOf, type BasicInfo, type SectionKey, type Sections } from './applicationForm'
import { estimateSourceKey, hasLargeConnector, hasWallOutlet, LARGE_CONNECTOR, maxAmps, suppliesByVenue } from './powerSupplies'

/** What each step of the form must contain before the applicant may move on, and before it can be submitted. */

type Data = Record<string, any>
type Check = (data: Data, basicInfo: BasicInfo | null, db: Db) => ValidationErrors | Promise<ValidationErrors>

/** Collects messages per field. */
function collector() {
  const errors: ValidationErrors = {}
  const add = (field: string, message: string) => { (errors[field] ??= []).push(message) }
  return { errors, add }
}

const SAFETY_ITEMS = [
  'equipmentUnobstructed', 'coveredPartitionSmokeDetector', 'emergencyEquipmentConfigured',
  'flameRetardantMaterials', 'escapeRoutesClear',
]

const checkVenueLayout: Check = (data, basicInfo) => {
  const { errors, add } = collector()
  if (isUnset(data.floorPlanFileId)) add('floorPlanFileId', '請上傳平面圖')

  const needsChecklist = venueIdsOf(basicInfo).some((id) =>
    /^(warehouse|north-|south-)/.test(id) || id === 'multi-function-hall')
  if (needsChecklist && SAFETY_ITEMS.some((item) => isUnset(data.safetyChecklist?.[item]))) {
    add('safetyChecklist', '請完成所有場地自我檢核項目')
  }

  if (isUnset(data.hasEntranceDisplay)) add('hasEntranceDisplay', '請選擇是否設置入口意象/戶外裝置')
  if (data.hasEntranceDisplay === 'yes') {
    if (isUnset(data.entranceDisplayFileId)) add('entranceDisplayFileId', '請上傳設計圖說')
    if (isUnset(data.securitySensorAware)) add('securitySensorAware', '請勾選入口意象/戶外裝置可行性確認')
  }

  if (isUnset(data.hasQueuingPlan)) add('hasQueuingPlan', '請選擇是否有排隊動線規劃圖')
  if (data.hasQueuingPlan === 'yes') {
    const attendance = data.estimatedDailyAttendance ?? null
    if (attendance === null) {
      add('estimatedDailyAttendance', '請填寫本次活動預估人次')
    } else if (!/^\+?[1-9]\d*$/.test(text(attendance)) || Number(attendance) > 4294967295) {
      add('estimatedDailyAttendance', '本次活動預估人次須為有效的正整數')
    }
    if (isUnset(data.queuingPlanFileId)) add('queuingPlanFileId', '請上傳排隊動線規劃圖')
    if (isUnset(data.queuingAwayFromWarehouse5)) add('queuingAwayFromWarehouse5', '請勾選排隊動線可行性確認')
  }

  const market = data.outdoorMarket
  if (isRecord(market) && !isUnset(market.hasRainPlan)) {
    if (!text(market.rainCancellationPolicy)) add('outdoorMarket.rainCancellationPolicy', '請填寫雨天取消政策')
    if (!text(market.cancellationAnnouncementLocation)) {
      add('outdoorMarket.cancellationAnnouncementLocation', '請填寫取消公告發佈位置')
    }
  }
  return errors
}

const checkPersonnel: Check = (data) => {
  const { errors, add } = collector()
  const personnel = list(data.personnel)
  if (personnel.length === 0) add('personnel', '請至少填寫一組人員資料')
  personnel.forEach((entry, index) => {
    const row = index + 1
    if (!isRecord(entry)) return add(`personnel.${index}`, `第 ${row} 筆人員資料格式錯誤`)
    if (!text(entry.name)) add(`personnel.${index}.name`, `第 ${row} 筆請填寫姓名`)
    if (!text(entry.phone)) add(`personnel.${index}.phone`, `第 ${row} 筆請填寫聯絡電話`)
    if (!text(entry.responsibility)) add(`personnel.${index}.responsibility`, `第 ${row} 筆請填寫負責項目`)
  })
  return errors
}

const checkInsurance: Check = (data) => {
  const { errors, add } = collector()
  if (isUnset(data.policyFileId)) add('policyFileId', '請上傳保險單')
  if (isUnset(data.confirmedAmountAndLocation)) add('confirmedAmountAndLocation', '請勾選確認保險金額與地點')
  return errors
}

const checkActivityFlow: Check = (data) => {
  const { errors, add } = collector()
  if (isUnset(data.flowFileId)) add('flowFileId', '請上傳活動流程文件')
  if (isUnset(data.hasLargeItems)) add('hasLargeItems', '請選擇是否有特殊機具進出需求')
  return errors
}

const HALF_HOUR = /^\d{4}-\d{2}-\d{2}T\d{2}:(?:00|30)$/

const INSPECTION_TIMES: Record<string, string> = {
  venueHandoverTime: '場地點交時間',
  outdoorHandoverTime: '戶外裝置位置點交時間',
  equipmentPickupTime: '領取設備時間',
  powerConnectionTime: '接電時間',
  networkConnectionTime: '接網路時間',
  safetyInspectionTime: '場地安檢時間',
  networkDisconnectTime: '斷網路時間',
  powerDisconnectTime: '斷電時間',
  equipmentReturnTime: '歸還設備時間',
  venueReturnTime: '場地點回時間',
}

const checkInspection: Check = (data) => {
  const { errors, add } = collector()
  for (const [field, label] of Object.entries(INSPECTION_TIMES)) {
    const value = text(data[field])
    if (value && !HALF_HOUR.test(value)) add(field, `${label}的分鐘僅能選擇 00 或 30`)
  }
  return errors
}

const checkFireProtection: Check = (data, basicInfo): ValidationErrors =>
  isFirePlanExempt(basicInfo) || !isBlank(data.evacuationPlanFileId)
    ? {}
    : { evacuationPlanFileId: ['請上傳消防防護計畫檔案'] }

/** A half-hour slot within service hours, 07:00 to 23:00. */
function parseIsolationTime(value: unknown): Date | null {
  const time = text(value)
  const date = HALF_HOUR.test(time) ? parseTaipei(time) : null
  if (!date) return null
  const clock = time.slice(11)
  return clock >= '07:00' && clock <= '23:00' ? date : null
}

const checkFireIsolation: Check = (data, basicInfo) => {
  const { errors, add } = collector()
  if (typeof data.needsFireIsolation !== 'boolean') {
    return { needsFireIsolation: ['請選擇是否需要消防隔離'] }
  }
  if (!data.needsFireIsolation) return errors

  if (!text(data.siteManager?.name)) add('siteManager.name', '請填寫現場管理人姓名')
  if (!text(data.siteManager?.phone)) add('siteManager.phone', '請填寫現場管理人手機號碼')

  const schedules = new Map<string, { index: number; periods: unknown[] }>()
  list(data.isolationSchedules).forEach((schedule, index) => {
    if (!isRecord(schedule)) return add(`isolationSchedules.${index}`, '消防隔離場地資料格式錯誤')
    const venueId = canonicalVenueId(schedule.venueId)
    if (!venueId) return add(`isolationSchedules.${index}.venueId`, '缺少消防隔離場地')
    if (schedules.has(venueId)) return add(`isolationSchedules.${index}.venueId`, '同一場地不可重複填寫')
    schedules.set(venueId, { index, periods: list(schedule.periods) })
  })

  for (const venueId of normalizeVenueIds(venueIdsOf(basicInfo))) {
    const name = venueName(venueId) ?? venueId
    const schedule = schedules.get(venueId)
    if (!schedule) {
      add('isolationSchedules', `${name}：請至少填寫一段消防隔離時間`)
      continue
    }
    const base = `isolationSchedules.${schedule.index}.periods`
    if (schedule.periods.length === 0) {
      add(base, `${name}：請至少填寫一段消防隔離時間`)
      continue
    }

    const valid: { index: number; start: Date; end: Date }[] = []
    schedule.periods.forEach((period, index) => {
      const key = `${base}.${index}`
      if (!isRecord(period)) return add(key, `${name}：隔離時段格式錯誤`)
      const start = parseIsolationTime(period.startTime)
      const end = parseIsolationTime(period.endTime)
      if (!start) add(`${key}.startTime`, `${name}：請選擇服務時間內的隔離開始時間`)
      if (!end) add(`${key}.endTime`, `${name}：請選擇服務時間內的隔離結束時間`)
      if (!start || !end) return
      if (end <= start) return add(`${key}.endTime`, `${name}：隔離結束時間必須晚於開始時間`)
      if (taipeiDate(start) !== taipeiDate(end)) {
        return add(`${key}.endTime`, `${name}：隔離開始與結束時間必須為同一天`)
      }
      if ((basicInfo?.moveInStartDate && taipeiDate(start) < basicInfo.moveInStartDate)
        || (basicInfo?.moveOutEndDate && taipeiDate(end) > basicInfo.moveOutEndDate)) {
        return add(`${key}.startTime`, `${name}：隔離日期必須介於進場開始日與撤場結束日之間`)
      }
      valid.push({ index, start, end })
    })
    valid.sort((a, b) => a.start.getTime() - b.start.getTime())
    valid.forEach((period, position) => {
      if (valid.slice(0, position).some((earlier) => period.start < earlier.end)) {
        add(`${base}.${period.index}.startTime`, `${name}：同一場地的消防隔離時段不可重疊`)
      }
    })
  }
  return errors
}

const checkElectricity: Check = async (data, basicInfo, db) => {
  const { errors, add } = collector()
  if (typeof data.needsElectricity !== 'boolean') {
    return { needsElectricity: ['請選擇本活動是否有用電需求'] }
  }
  if (!data.needsElectricity) return errors

  if (typeof data.needs24Hour !== 'boolean') add('needs24Hour', '請選擇是否需要 24 小時用電')
  if (typeof data.needsOutdoorPower !== 'boolean') add('needsOutdoorPower', '請選擇是否需要戶外用電')

  const venueIds = normalizeVenueIds(venueIdsOf(basicInfo))
  const supplies = await suppliesByVenue(venueIds, db)
  const largeConnectorVenues = venueIds.filter((id) => hasLargeConnector(supplies.get(id) ?? []))
  const hasOutletVenue = venueIds.some((id) => hasWallOutlet(id, supplies.get(id) ?? []))

  if (hasOutletVenue && typeof data.smallEquipmentOnly !== 'boolean') {
    add('smallEquipmentOnly', '請選擇是否有自備器材')
  }
  if (largeConnectorVenues.length > 0) {
    if (!text(data.electricianName)) add('electricianName', '請填寫電氣技師姓名')
    if (!text(data.electricianPhone)) add('electricianPhone', '請填寫電氣技師聯絡電話')
    if (isUnset(data.electricianLicenseFileId)) add('electricianLicenseFileId', '請上傳電氣技師證明文件')
  }

  const seen = new Set<string>()
  list(data.powerEstimates).forEach((estimate, index) => {
    const key = `powerEstimates.${index}`
    if (!isRecord(estimate)) return add(key, '預估用電資料格式不正確。')
    const venueId = canonicalVenueId(estimate.venueId)
    if (!largeConnectorVenues.includes(venueId)) {
      return add(`${key}.venueId`, '請指定已申請且具有大美規電源設備的場地。')
    }
    const devices = (supplies.get(venueId) ?? []).filter((supply) => supply.connector === LARGE_CONNECTOR)
    const sourceKey = estimateSourceKey(estimate, devices)
    // An old estimate that names no supply is kept, without a supply's limit.
    const device = sourceKey ? devices.find((supply) => supply.sourceKey === sourceKey) : undefined
    if (sourceKey && !device) return add(`${key}.sourceKey`, '指定的電源設備不屬於此場地。')

    const identity = `${venueId}:${sourceKey ?? 'legacy'}`
    if (seen.has(identity)) add(`${key}.sourceKey`, '同一台電源設備不可重複填寫。')
    seen.add(identity)

    for (const field of ['breakerAmps', 'phaseR', 'phaseS', 'phaseT']) {
      const value = estimate[field] ?? null
      if (value === null) continue
      if (!isNumeric(value) || Number(value) < 0) {
        add(`${key}.${field}`, '填寫時必須為大於或等於 0 的安培數。')
      } else if (field === 'breakerAmps' && device) {
        const limit = maxAmps(device)
        if (limit !== null && Number(value) > limit) {
          add(`${key}.${field}`, `預計配置無熔絲開關規格不可超過此設備的 ${limit} A。`)
        }
      }
    }
  })

  if (data.needs24Hour === true) {
    if (isUnset(data.has24HourBreaker)) add('has24HourBreaker', '請勾選 24 小時用電斷路器確認')
    if (!text(data.equipment24Hour)) add('equipment24Hour', '請填寫 24 小時用電設備說明')
  }
  if (data.needsOutdoorPower === true) {
    if (isUnset(data.hasOutdoorBreakerAndRCD)) add('hasOutdoorBreakerAndRCD', '請勾選戶外用電斷路器與漏電斷路器確認')
    if (!text(data.outdoorEquipment)) add('outdoorEquipment', '請填寫戶外用電設備說明')
  }

  if ((largeConnectorVenues.length > 0 || hasOutletVenue) && data.smallEquipmentOnly === true) {
    const equipment = list(data.smallEquipmentList)
    if (equipment.length === 0) add('smallEquipmentList', '請至少填寫一筆自備器材')
    equipment.forEach((item, index) => {
      const key = `smallEquipmentList.${index}`
      const label = `自備器材第 ${index + 1} 筆`
      if (!isRecord(item)) return add(key, `${label}格式錯誤`)
      const isPositive = (value: unknown) => isNumeric(value) && Number(value) > 0
      if (!text(item.name)) add(`${key}.name`, `${label}：請填寫設備名稱`)
      if (!isPositive(item.quantity) || !Number.isInteger(Number(item.quantity))) {
        add(`${key}.quantity`, `${label}：數量須為大於 0 的整數`)
      }
      if (!isPositive(item.wattage)) add(`${key}.wattage`, `${label}：瓦數須大於 0`)
      if (!isPositive(item.voltage)) add(`${key}.voltage`, `${label}：支援電壓須大於 0`)
    })
  }
  return errors
}

const plateNumberOf = (entry: unknown) => text(typeof entry === 'string' ? entry : (entry as any)?.plateNumber)

const checkVehicle: Check = (data) => {
  const { errors, add } = collector()
  if (typeof data.needsVehicleAccess !== 'boolean') {
    return { needsVehicleAccess: ['請選擇本次活動是否需要車輛進出園區'] }
  }
  if (!data.needsVehicleAccess) return errors
  if (!text(data.responsiblePerson)) add('responsiblePerson', '請填寫車輛負責人員')
  if (!text(data.contactPhone)) add('contactPhone', '請填寫聯絡電話')
  const plates = list(data.licensePlates)
  if (plates.length === 0) add('licensePlates', '請至少填寫一筆車牌號碼')
  plates.forEach((entry, index) => {
    if (!plateNumberOf(entry)) add(`licensePlates.${index}.plateNumber`, '請填寫車牌號碼')
  })
  return errors
}

const INCOMPLETE = '請完成必填項目後再前往下一步'

/** Checks run when the applicant moves on from a step, with the headline of the error. */
const STEP_CHECKS: Partial<Record<SectionKey, { check: Check; headline: string }>> = {
  venueLayout: { check: checkVenueLayout, headline: INCOMPLETE },
  personnel: { check: checkPersonnel, headline: INCOMPLETE },
  insurance: { check: checkInsurance, headline: INCOMPLETE },
  activityFlow: { check: checkActivityFlow, headline: INCOMPLETE },
  electricity: { check: checkElectricity, headline: INCOMPLETE },
  fireProtection: { check: checkFireProtection, headline: INCOMPLETE },
  fireIsolation: { check: checkFireIsolation, headline: '請完成所有場地的消防隔離時段後再前往下一步' },
  vehicle: { check: checkVehicle, headline: INCOMPLETE },
  inspection: { check: checkInspection, headline: '請確認已填寫的時間格式正確' },
}

/** What is wrong with a step, or null when the applicant may move on. */
export async function checkStep(key: SectionKey, data: Data, basicInfo: BasicInfo | null, db: Db) {
  const step = STEP_CHECKS[key]
  if (!step) return null
  const errors = await step.check(data, basicInfo, db)
  return Object.keys(errors).length > 0 ? { errors, headline: step.headline } : null
}

/** What is missing from the whole form before it can be submitted. */
export async function checkSubmission(sections: Sections, db: Db): Promise<ValidationErrors> {
  const { errors, add } = collector()
  const { basicInfo, fireIsolation, vehicle } = sections

  if (!basicInfo?.activityName) add('basicInfo', '請填寫活動名稱')
  if (!basicInfo?.organizationName) add('basicInfo', '請填寫申請單位')
  if (isUnset(basicInfo?.venueIds)) add('basicInfo', '請選擇使用場地')
  if (!sections.insurance?.policyFileId) add('insurance', '請上傳保險單')
  if (isUnset(sections.personnel?.personnel)) add('personnel', '請填寫場地使用負責人員')
  if (!isFirePlanExempt(basicInfo) && isBlank(sections.fireProtection?.evacuationPlanFileId)) {
    add('fireProtection', '請上傳消防防護計畫檔案')
  }

  if (fireIsolation?.needsFireIsolation) {
    const isolationErrors = await checkFireIsolation({
      needsFireIsolation: true,
      siteManager: fireIsolation.siteManager,
      isolationSchedules: fireIsolation.isolationSchedules,
    }, basicInfo, db)
    if (Object.keys(isolationErrors).length > 0) add('fireIsolation', '請完成所有租用場地的消防隔離時段')
  }

  if (vehicle?.needsVehicleAccess) {
    const plates = list(vehicle.licensePlates)
    if (!text(plates[0]?.responsiblePerson)) add('vehicle', '請填寫車輛負責人員')
    if (!text(plates[0]?.contactPhone)) add('vehicle', '請填寫車輛聯絡電話')
    if (plates.length === 0) add('vehicle', '請至少填寫一筆車牌號碼')
    else if (plates.some((entry) => !plateNumberOf(entry))) add('vehicle', '請完整填寫所有車牌號碼')
  }
  return errors
}
