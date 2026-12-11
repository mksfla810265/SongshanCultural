<script setup lang="ts">
import { getVenueById } from '~~/shared/constants/venues'
import { buildDeviceEstimates, type DeviceEstimate } from '~~/shared/utils/power-estimates'
import { areFireIsolationSchedulesComplete } from '~~/shared/utils/fire-isolation-progress'
import { isFireProtectionPlanExempt } from '~~/shared/utils/fire-protection-progress'
import { vehicleRuleKeys } from '~~/shared/utils/vehicle-progress'
import { parkClosureDateSuffix } from '~/utils/activityDateRange'
import {
  requiresVenueLayoutSafetyChecklist,
  venueLayoutSafetyChecklistKeys,
} from '~~/shared/utils/venue-layout-progress'

definePageMeta({ layout: 'applicant' })

interface ApplicationPayload extends Record<string, unknown> {
  status?: string
  submittedAt?: string | null
  formLocked?: boolean
  sectionLocks?: Record<string, boolean>
  attachmentsPurged?: boolean
  attachmentsPurgeMessage?: string | null
  basicInfo?: Record<string, unknown> | null
  venueLayout?: Record<string, unknown> | null
  personnel?: Record<string, unknown> | null
  insurance?: Record<string, unknown> | null
  activityFlow?: Record<string, unknown> | null
  electricity?: Record<string, unknown> | null
  vehicle?: Record<string, unknown> | null
  fireProtection?: Record<string, unknown> | null
  fireIsolation?: Record<string, unknown> | null
  outdoor?: Record<string, unknown> | null
  inspection?: Record<string, unknown> | null
}

interface SubmitApplicationResponse {
  id: string
  status: string
  submittedAt: string
}

interface ElectricityVenueCapability {
  venueId: string
  venueName?: string
  hasLargeAmericanQuickConnector?: boolean
  hasWallOutlet?: boolean
  supplies?: Array<{
    sourceKey: string
    type?: string
    connector?: string | null
  }>
}

interface ElectricityVenueCapabilitiesResponse {
  venues?: ElectricityVenueCapability[]
}

interface FileMetadata {
  fileId?: string
  id?: string
  name?: string
  filename?: string
  url?: string
  downloadUrl?: string
}

interface PreviewFieldContext {
  application: ApplicationPayload
  sectionData: Record<string, unknown>
}

type PreviewFieldKind = 'text' | 'yesNo' | 'choice' | 'confirmation' | 'dateTime' | 'file' | 'fileList' | 'fireIsolationSchedules'

interface PreviewFieldDefinition {
  key: string
  label: string
  group?: string
  kind?: PreviewFieldKind
  required?: boolean | ((context: PreviewFieldContext) => boolean)
  visible?: (context: PreviewFieldContext) => boolean
  complete?: (value: unknown, context: PreviewFieldContext) => boolean
  format?: (value: unknown, context: PreviewFieldContext) => string
  value?: (context: PreviewFieldContext) => unknown
  fullWidth?: boolean
}

interface PreviewSectionDefinition {
  key: keyof ApplicationPayload
  path: string
  label: string
  fields: PreviewFieldDefinition[]
}

interface PreviewSection extends PreviewSectionDefinition {
  data: Record<string, unknown>
  fields: PreviewFieldDefinition[]
  progress: number
  complete: boolean
}

interface PreviewFieldGroup {
  key: string
  label: string
  fields: PreviewFieldDefinition[]
}

const route = useRoute()
const applicationId = computed(() => route.params.id as string)
const notificationStore = useNotificationStore()

const { data: application, status: fetchStatus, refresh: refreshApplication } = await useFetch<ApplicationPayload>(
  computed(() => `/api/applications/${applicationId.value}`),
)
const { data: venuePowerData } = await useFetch<ElectricityVenueCapabilitiesResponse>(
  computed(() => `/api/applications/${applicationId.value}/venue-power-supplies`),
  { default: () => ({ venues: [] }) },
)

const isSubmitting = ref(false)
const showConfirm = ref(false)
const fileMetadata = ref<Record<string, FileMetadata>>({})

const formLocked = computed(() => Boolean(application.value?.formLocked))
const attachmentsPurged = computed(() => Boolean(application.value?.attachmentsPurged))
const attachmentsPurgeMessage = computed(() =>
  application.value?.attachmentsPurgeMessage || '已超過結案兩個月後，資料已被刪除',
)
const isSubmitted = computed(() => Boolean(application.value?.submittedAt))
const applicationStatusLabel = computed(() => {
  const labels: Record<string, string> = {
    draft: '填寫中',
    submitted: '審核中',
    reviewing: '審核中',
    in_review: '審核中',
    approved: '已核准',
    rejected: '已退件',
    closed: '已結案',
    completed: '已結案',
  }

  return labels[String(application.value?.status ?? 'draft')] ?? '填寫中'
})
const applicationStatusClasses = computed(() => {
  const status = String(application.value?.status ?? 'draft')
  if (status === 'reviewing' || status === 'submitted' || status === 'in_review') {
    return { dot: 'bg-amber-500', text: 'text-amber-700' }
  }
  if (status === 'approved') {
    return { dot: 'bg-emerald-500', text: 'text-emerald-700' }
  }
  if (status === 'rejected') {
    return { dot: 'bg-red-500', text: 'text-red-700' }
  }
  if (status === 'closed' || status === 'completed') {
    return { dot: 'bg-gray-500', text: 'text-gray-700' }
  }
  return { dot: 'bg-orange-500', text: 'text-orange-700' }
})
const basicInfo = computed(() => application.value?.basicInfo ?? {})
const selectedVenueIds = computed(() => {
  const venueIds = basicInfo.value.venueIds
  return Array.isArray(venueIds)
    ? venueIds.filter((venueId): venueId is string => typeof venueId === 'string')
    : []
})
const hasOutdoorVenue = computed(() => selectedVenueIds.value.some(
  venueId => getVenueById(venueId)?.category === 'outdoor',
))
const hasOutdoorInstallations = computed(() =>
  application.value?.outdoor?.hasOutdoorInstallations === 'yes',
)
const electricityCapabilities = computed(() => {
  const venues = venuePowerData.value?.venues ?? []
  const hasLargeConnector = (venue: ElectricityVenueCapability) =>
    venue.hasLargeAmericanQuickConnector
    ?? venue.supplies?.some(supply => supply.connector?.trim() === '大美規快速接頭')
    ?? false

  return {
    requiresElectricianAndPowerEstimates: venues.some(hasLargeConnector),
    requiresSelfSuppliedEquipmentSelection: venues.some(venue =>
      venue.hasWallOutlet
      || venue.supplies?.some(supply => supply.type === 'outlet' || supply.connector?.trim() === '壁插'),
    ),
    supportsSelfSuppliedEquipment: venues.some(venue =>
      hasLargeConnector(venue)
      || venue.hasWallOutlet
      || venue.supplies?.some(supply => supply.type === 'outlet' || supply.connector?.trim() === '壁插'),
    ),
  }
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

function hasValue(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return false
  if (Array.isArray(value)) return value.length > 0
  return true
}

function hasYesNo(value: unknown) {
  return value === 'yes' || value === 'no'
}

function hasPositiveInteger(value: unknown) {
  if (value === '' || value === null || value === undefined) return false
  const number = Number(value)
  return Number.isInteger(number) && number > 0
}

function getValueByPath(data: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => {
    return isRecord(value) ? value[key] : undefined
  }, data)
}

function formatDate(value: unknown) {
  if (!hasText(value)) return ''
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[1]}/${match[2]}/${match[3]}` : value.trim()
}

function formatDateTime(value: unknown) {
  if (!hasText(value)) return ''
  const normalized = value.trim().replace(' ', 'T')
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  return match ? `${match[1]}/${match[2]}/${match[3]} ${match[4]}:${match[5]}` : value.trim()
}

function formatYesNo(value: unknown) {
  if (value === 'yes' || value === true) return '是'
  if (value === 'no' || value === false) return '否'
  return ''
}

function formatConfirmation(value: unknown) {
  return value === true ? '已確認' : ''
}

function formatVenueList(value: unknown) {
  if (!Array.isArray(value)) return ''
  return value
    .filter((venueId): venueId is string => typeof venueId === 'string')
    .map(venueId => getVenueById(venueId)?.name ?? venueId)
    .join('、')
}

function formatDateRange(range: unknown) {
  if (!isRecord(range)) return '—'
  const start = formatDate(range.start)
  const end = formatDate(range.end)
  if (!start && !end) return '—'
  const dateRange = start === end || !end ? start : `${start} 至 ${end}`
  return `${dateRange}${parkClosureDateSuffix(start, end)}`
}

function formatUsagePeriods(_value: unknown, context: PreviewFieldContext) {
  const periods = context.sectionData.venueApplicationDates
  if (Array.isArray(periods) && periods.length > 0) {
    return periods.map((period) => {
      if (!isRecord(period)) return ''
      const venueId = typeof period.venueId === 'string' ? period.venueId : ''
      const venueName = typeof period.venueName === 'string'
        ? period.venueName
        : getVenueById(venueId)?.name ?? venueId
      return [
        venueName,
        `進場：${formatDateRange(period.moveIn)}`,
        `活動：${formatDateRange(period.activity)}`,
        `撤場：${formatDateRange(period.moveOut)}`,
      ].filter(Boolean).join('｜')
    }).filter(Boolean).join('\n')
  }

  return [
    `進場：${formatDateRange({ start: context.sectionData.moveInStartDate, end: context.sectionData.moveInEndDate })}`,
    `活動：${formatDateRange({ start: context.sectionData.activityStartDate, end: context.sectionData.activityEndDate })}`,
    `撤場：${formatDateRange({ start: context.sectionData.moveOutStartDate, end: context.sectionData.moveOutEndDate })}`,
  ].join('\n')
}

function contactEntries(context: PreviewFieldContext) {
  const businessContacts = context.sectionData.businessContacts
  if (Array.isArray(businessContacts) && businessContacts.length > 0) return businessContacts

  const contacts: unknown[] = []
  if (isRecord(context.sectionData.primaryContact)) contacts.push(context.sectionData.primaryContact)
  const secondaryContacts = context.sectionData.secondaryContacts
  if (Array.isArray(secondaryContacts)) contacts.push(...secondaryContacts)
  else if (isRecord(context.sectionData.secondaryContact)) contacts.push(context.sectionData.secondaryContact)
  return contacts
}

function formatContacts(_value: unknown, context: PreviewFieldContext) {
  return contactEntries(context).map((contact, index) => {
    if (!isRecord(contact)) return ''
    const name = hasText(contact.name) ? contact.name.trim() : '—'
    const phone = hasText(contact.phone) ? contact.phone.trim() : '—'
    return `${index + 1}. ${name}｜${phone}`
  }).filter(Boolean).join('\n')
}

function formatPersonnel(value: unknown) {
  if (!Array.isArray(value)) return ''
  return value.map((person, index) => {
    if (!isRecord(person)) return ''
    return `${index + 1}. ${String(person.name ?? '—')}｜${String(person.phone ?? '—')}｜${String(person.responsibility ?? '—')}`
  }).filter(Boolean).join('\n')
}

function completePersonnel(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return false
  return value.every(person =>
    isRecord(person)
    && hasText(person.name)
    && typeof person.phone === 'string'
    && /^\d{10}$/.test(person.phone.trim())
    && hasText(person.responsibility),
  )
}

function formatPowerEstimates(value: unknown) {
  if (!Array.isArray(value)) return ''
  return buildDeviceEstimates(venuePowerData.value?.venues ?? [], value.filter(isRecord) as DeviceEstimate[]).map((estimate) => {
    const venueName = String(estimate.venueName ?? getVenueById(String(estimate.venueId ?? ''))?.name ?? estimate.venueId ?? '')
    return `${venueName}｜${estimate.label}｜無熔絲開關 ${estimate.breakerAmps ?? '—'} A｜R 相 ${estimate.phaseR ?? '—'} A｜S 相 ${estimate.phaseS ?? '—'} A｜T 相 ${estimate.phaseT ?? '—'} A`
  }).filter(Boolean).join('\n')
}

function completePowerEstimates(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return false
  return value.every(estimate =>
    isRecord(estimate)
    && [estimate.breakerAmps, estimate.phaseR, estimate.phaseS, estimate.phaseT].every((value) => {
      if (value === '' || value === null || value === undefined) return true
      const number = Number(value)
      return Number.isFinite(number) && number >= 0
    }),
  )
}

function formatEquipment(value: unknown) {
  if (!Array.isArray(value)) return ''
  return value.map((item, index) => {
    if (!isRecord(item)) return ''
    const notes = hasText(item.notes) ? `｜備註：${item.notes.trim()}` : ''
    return `${index + 1}. ${String(item.name ?? '—')}｜${item.quantity ?? '—'} 件｜單台 ${item.wattage ?? '—'} W｜${item.voltage ?? '—'} V${notes}`
  }).filter(Boolean).join('\n')
}

function completeEquipment(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return false
  return value.every(item =>
    isRecord(item)
    && hasText(item.name)
    && Number(item.quantity) > 0
    && Number(item.wattage) > 0
    && Number(item.voltage) > 0,
  )
}

const vehicleRuleLabels: Record<string, string> = {
  unloadingRouteHours: '依規定時段及路線卸貨',
  daytimeTemporaryZoneHours: '遵守日間臨停區時段',
  advanceVehicleRegistration: '事前完成車輛登記',
  temporaryVehicleChangeProcedure: '臨時更換車輛依程序辦理',
  vehicleWeightAndSpeedLimits: '遵守載重與速限',
  engineOffAndParkingLimit: '熄火並遵守停車時間',
  violationPenalty: '了解違規處理方式',
  vehicleManagementGuidelines: '遵守園區車輛管理規範',
}

function formatVehicleRules(value: unknown) {
  if (!isRecord(value)) return ''
  const confirmed = vehicleRuleKeys.filter(key => value[key] === true).map(key => vehicleRuleLabels[key])
  return confirmed.join('、')
}

function completeVehicleRules(value: unknown) {
  return isRecord(value) && vehicleRuleKeys.every(key => value[key] === true)
}

function formatLicensePlates(value: unknown) {
  if (!Array.isArray(value)) return ''
  return value.map((plate, index) => {
    if (typeof plate === 'string') return `${index + 1}. ${plate}`
    if (!isRecord(plate)) return ''
    return `${index + 1}. ${String(plate.plateNumber ?? '—')}`
  }).filter(Boolean).join('\n')
}

function completeLicensePlates(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return false
  return value.every(plate =>
    (typeof plate === 'string' && hasText(plate))
    || (isRecord(plate) && hasText(plate.plateNumber)),
  )
}

function formatLabeledRecord(value: unknown, labels: Record<string, string>) {
  if (!isRecord(value)) return ''
  return Object.entries(value).map(([key, item]) => {
    const label = labels[key] ?? key
    const formatted = typeof item === 'boolean' ? (item ? '是' : '否') : String(item || '—')
    return `${label}：${formatted}`
  }).join('\n')
}

function formatFireReasons(value: unknown) {
  return formatLabeledRecord(value, {
    dustAndConstruction: '粉塵或施工',
    smokeAndFlash: '煙霧或閃光特效',
    other: '其他原因',
  })
}

function formatFireIsolationPeriod(startValue: unknown, endValue: unknown) {
  const formattedStart = formatDateTime(startValue) || '未填寫'
  const formattedEnd = formatDateTime(endValue) || '未填寫'
  if (!hasText(startValue) || !hasText(endValue)) return `${formattedStart} ～ ${formattedEnd}`

  const startMatch = startValue.trim().replace(' ', 'T').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/)
  const endMatch = endValue.trim().replace(' ', 'T').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/)
  if (startMatch?.[1] && startMatch[1] === endMatch?.[1] && endMatch[2]) {
    return `${formattedStart} ～ ${endMatch[2]}`
  }

  return `${formattedStart} ～ ${formattedEnd}`
}

function formatFireIsolationSchedules(value: unknown) {
  if (!Array.isArray(value)) return ''

  return value.map((schedule) => {
    if (!isRecord(schedule)) return ''
    const venueId = hasText(schedule.venueId) ? schedule.venueId.trim() : ''
    const venueName = hasText(schedule.venueName)
      ? schedule.venueName.trim()
      : getVenueById(venueId)?.name ?? venueId ?? '未指定場地'
    const periods = Array.isArray(schedule.periods) ? schedule.periods : []
    const periodLines = periods.map((period, index) => {
      if (!isRecord(period)) return ''
      return `  時段 ${index + 1}：${formatFireIsolationPeriod(period.startTime, period.endTime)}`
    }).filter(Boolean)

    return [venueName || '未指定場地', ...periodLines].join('\n')
  }).filter(Boolean).join('\n\n')
}

function fireIsolationScheduleEntries(value: unknown) {
  if (!Array.isArray(value)) return []

  return value.map((schedule, scheduleIndex) => {
    if (!isRecord(schedule)) return null
    const venueId = hasText(schedule.venueId) ? schedule.venueId.trim() : ''
    const venueName = hasText(schedule.venueName)
      ? schedule.venueName.trim()
      : getVenueById(venueId)?.name ?? venueId ?? '未指定場地'
    const periods = (Array.isArray(schedule.periods) ? schedule.periods : [])
      .map((period, periodIndex) => isRecord(period)
        ? {
            key: `${venueId || scheduleIndex}-${periodIndex}`,
            label: `時段 ${periodIndex + 1}`,
            value: formatFireIsolationPeriod(period.startTime, period.endTime),
          }
        : null)
      .filter(period => period !== null)

    return {
      key: venueId || String(scheduleIndex),
      venueName: venueName || '未指定場地',
      periods,
    }
  }).filter(schedule => schedule !== null)
}

function sectionContext(sectionKey: keyof ApplicationPayload): PreviewFieldContext {
  const app = application.value ?? {}
  const rawSection = app[sectionKey]
  return {
    application: app,
    sectionData: isRecord(rawSection) ? rawSection : {},
  }
}

function fieldValue(field: PreviewFieldDefinition, context: PreviewFieldContext) {
  return field.value ? field.value(context) : getValueByPath(context.sectionData, field.key)
}

function isFieldRequired(field: PreviewFieldDefinition, context: PreviewFieldContext) {
  return typeof field.required === 'function' ? field.required(context) : Boolean(field.required)
}

function isFieldComplete(field: PreviewFieldDefinition, context: PreviewFieldContext) {
  if (!isFieldRequired(field, context)) return true
  const value = fieldValue(field, context)
  if (field.complete) return field.complete(value, context)
  if (field.kind === 'yesNo') return hasYesNo(value)
  if (field.kind === 'choice') return typeof value === 'boolean'
  if (field.kind === 'confirmation') return value === true
  return hasValue(value)
}

function displayValue(field: PreviewFieldDefinition, context: PreviewFieldContext) {
  const value = fieldValue(field, context)
  const emptyLabel = isFieldRequired(field, context) ? '尚未填寫' : '未提供（非必填）'
  if (field.format) return field.format(value, context) || emptyLabel
  if (field.kind === 'yesNo' || field.kind === 'choice') return formatYesNo(value) || emptyLabel
  if (field.kind === 'confirmation') return formatConfirmation(value) || (isFieldRequired(field, context) ? '尚未確認' : '未確認（非必填）')
  if (field.kind === 'dateTime') return formatDateTime(value) || emptyLabel
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (Array.isArray(value)) return value.length > 0 ? value.join('、') : emptyLabel
  return hasValue(value) ? String(value) : emptyLabel
}

function fieldIsMissing(field: PreviewFieldDefinition, context: PreviewFieldContext) {
  return isFieldRequired(field, context) && !isFieldComplete(field, context)
}

function requiredWhen(path: string, expected: unknown) {
  return (context: PreviewFieldContext) => getValueByPath(context.sectionData, path) === expected
}

function visibleWhen(path: string, expected: unknown) {
  return (context: PreviewFieldContext) => getValueByPath(context.sectionData, path) === expected
}

const venueSafetyChecklistLabels: Record<string, string> = {
  equipmentUnobstructed: '消防栓、機電設備、機房及空調開關前方保持暢通',
  coveredPartitionSmokeDetector: '有頂蓋的獨立隔間已增設偵煙設備與透氣孔',
  emergencyEquipmentConfigured: '避難指示、緊急照明與滅火器已依規定配置',
  flameRetardantMaterials: '窗簾、布幕、地毯等材料符合防焰規定',
  escapeRoutesClear: '逃生通道維持 150 公分以上並保持逃生門暢通',
}

function formatVenueSafetyChecklist(value: unknown) {
  const checklist = isRecord(value) ? value : {}
  return venueLayoutSafetyChecklistKeys
    .map(key => `${checklist[key] === true ? '✓' : '○'} ${venueSafetyChecklistLabels[key]}`)
    .join('\n')
}

function completeVenueSafetyChecklist(value: unknown) {
  return isRecord(value) && venueLayoutSafetyChecklistKeys.every(key => value[key] === true)
}

function formatOutdoorMarket(value: unknown) {
  if (!isRecord(value)) return ''

  const lines = [
    `${value.hasRainPlan === true ? '✓' : '○'} 已備妥雨天備案`,
    `${value.queuingOverflow === true ? '✓' : '○'} 排隊動線不會影響園區主要通道`,
    `${value.volumeAware === true ? '✓' : '○'} 音量符合園區規範`,
    `${value.waterPoolAware === true ? '✓' : '○'} 已確認水池周邊安全`,
    `${value.nightCleanup === true ? '✓' : '○'} 已確認夜間清潔安排`,
    `${value.fireExtinguisher === true ? '✓' : '○'} 已確認滅火器配置`,
    `${value.stageAudience === true ? '✓' : '○'} 已確認舞臺與觀眾區配置`,
  ]

  if (value.hasRainPlan === true) {
    lines.splice(1, 0,
      `雨天取消政策：${hasText(value.rainCancellationPolicy) ? value.rainCancellationPolicy.trim() : '未提供'}`,
      `取消公告位置：${hasText(value.cancellationAnnouncementLocation) ? value.cancellationAnnouncementLocation.trim() : '未提供'}`,
    )
  }

  return lines.join('\n')
}

function groupPreviewFields(fields: PreviewFieldDefinition[]): PreviewFieldGroup[] {
  const groups: PreviewFieldGroup[] = []

  fields.forEach((field) => {
    const label = field.group ?? ''
    const key = label || '__default'
    const existingGroup = groups.find(group => group.key === key)
    if (existingGroup) {
      existingGroup.fields.push(field)
      return
    }

    groups.push({ key, label, fields: [field] })
  })

  return groups
}

const sectionDefinitions: PreviewSectionDefinition[] = [
  {
    key: 'basicInfo',
    path: 'basic-info',
    label: '基本資料',
    fields: [
      { key: 'organizationName', label: '申請單位' },
      { key: 'unifiedBusinessNumber', label: '統一編號' },
      { key: 'activityName', label: '活動名稱' },
      { key: 'contacts', label: '聯絡人', value: context => contactEntries(context), format: formatContacts, fullWidth: true },
      { key: 'venueIds', label: '租用場地', format: formatVenueList, fullWidth: true },
      { key: 'usagePeriods', label: '使用時段', value: context => context.sectionData.venueApplicationDates, format: formatUsagePeriods, fullWidth: true },
      { key: 'activityType', label: '活動類型', required: true },
      { key: 'admissionType', label: '入場方式', required: true },
      { key: 'activityDescription', label: '活動說明', required: true, fullWidth: true },
      { key: 'businessAttachmentFileIds', label: '業務附件', kind: 'fileList', fullWidth: true },
    ],
  },
  {
    key: 'venueLayout',
    path: 'venue-layout',
    label: '場地配置',
    fields: [
      { key: 'floorPlanFileId', label: '平面圖', group: '配置圖面', kind: 'file', required: true },
      { key: 'elevationPlanFileId', label: '立面圖、示意圖或其他說明', group: '配置圖面', kind: 'file' },
      {
        key: 'safetyChecklist',
        label: '檢核結果',
        group: '場地自我檢核',
        required: () => requiresVenueLayoutSafetyChecklist(selectedVenueIds.value),
        visible: () => requiresVenueLayoutSafetyChecklist(selectedVenueIds.value),
        complete: completeVenueSafetyChecklist,
        format: formatVenueSafetyChecklist,
        fullWidth: true,
      },
      { key: 'hasEntranceDisplay', label: '是否設置入口意象／戶外裝置', group: '入口意象／戶外裝置', kind: 'yesNo', required: true },
      { key: 'entranceDisplayFileId', label: '設計圖說', group: '入口意象／戶外裝置', kind: 'file', required: requiredWhen('hasEntranceDisplay', 'yes'), visible: visibleWhen('hasEntranceDisplay', 'yes') },
      { key: 'securitySensorAware', label: '可行性確認', group: '入口意象／戶外裝置', kind: 'confirmation', required: requiredWhen('hasEntranceDisplay', 'yes'), visible: visibleWhen('hasEntranceDisplay', 'yes') },
      { key: 'hasQueuingPlan', label: '是否有排隊動線規劃圖', group: '排隊動線', kind: 'yesNo', required: true },
      { key: 'estimatedDailyAttendance', label: '預估人次（人／日）', group: '排隊動線', required: requiredWhen('hasQueuingPlan', 'yes'), visible: visibleWhen('hasQueuingPlan', 'yes'), complete: hasPositiveInteger },
      { key: 'queuingPlanFileId', label: '排隊動線規劃圖', group: '排隊動線', kind: 'file', required: requiredWhen('hasQueuingPlan', 'yes'), visible: visibleWhen('hasQueuingPlan', 'yes') },
      { key: 'queuingAwayFromWarehouse5', label: '排隊動線可行性確認', group: '排隊動線', kind: 'confirmation', required: requiredWhen('hasQueuingPlan', 'yes'), visible: visibleWhen('hasQueuingPlan', 'yes') },
      { key: 'outdoorMarket', label: '確認事項', group: '戶外市集', format: formatOutdoorMarket, fullWidth: true, visible: () => hasOutdoorVenue.value },
    ],
  },
  {
    key: 'personnel',
    path: 'personnel',
    label: '場地使用負責人員',
    fields: [
      { key: 'personnel', label: '人員名單（姓名｜手機號碼｜負責項目）', required: true, complete: completePersonnel, format: formatPersonnel, fullWidth: true },
    ],
  },
  {
    key: 'insurance',
    path: 'insurance',
    label: '保險資料',
    fields: [
      { key: 'policyFileId', label: '保險單', kind: 'file', required: true },
      { key: 'confirmedAmountAndLocation', label: '保險金額與地點確認', kind: 'confirmation', required: true },
    ],
  },
  {
    key: 'activityFlow',
    path: 'activity-flow',
    label: '活動流程',
    fields: [
      { key: 'flowFileId', label: '活動流程文件', kind: 'file', required: true },
      { key: 'hasLargeItems', label: '是否有特殊機具進出需求', kind: 'yesNo', required: true },
    ],
  },
  {
    key: 'electricity',
    path: 'electricity',
    label: '用電需求',
    fields: [
      { key: 'needsElectricity', label: '是否有用電需求', kind: 'choice', required: true },
      { key: 'electricianName', label: '電氣技師姓名', required: () => electricityCapabilities.value.requiresElectricianAndPowerEstimates, visible: visibleWhen('needsElectricity', true) },
      { key: 'electricianPhone', label: '電氣技師聯絡電話', required: () => electricityCapabilities.value.requiresElectricianAndPowerEstimates, visible: visibleWhen('needsElectricity', true) },
      { key: 'electricianLicenseFileId', label: '電氣技師證明文件', kind: 'file', required: () => electricityCapabilities.value.requiresElectricianAndPowerEstimates, visible: visibleWhen('needsElectricity', true) },
      { key: 'powerEstimates', label: '各場地三相預估用電量', required: false, visible: visibleWhen('needsElectricity', true), complete: completePowerEstimates, format: formatPowerEstimates, fullWidth: true },
      { key: 'needs24Hour', label: '是否需要 24 小時用電', kind: 'choice', required: requiredWhen('needsElectricity', true), visible: visibleWhen('needsElectricity', true) },
      { key: 'has24HourBreaker', label: '24 小時用電斷路器確認', kind: 'confirmation', required: requiredWhen('needs24Hour', true), visible: visibleWhen('needs24Hour', true) },
      { key: 'equipment24Hour', label: '24 小時用電設備說明', required: requiredWhen('needs24Hour', true), visible: visibleWhen('needs24Hour', true), fullWidth: true },
      { key: 'needsOutdoorPower', label: '是否需要戶外用電', kind: 'choice', required: requiredWhen('needsElectricity', true), visible: visibleWhen('needsElectricity', true) },
      { key: 'hasOutdoorBreakerAndRCD', label: '戶外用電安全裝置確認', kind: 'confirmation', required: requiredWhen('needsOutdoorPower', true), visible: visibleWhen('needsOutdoorPower', true) },
      { key: 'outdoorEquipment', label: '戶外用電設備說明', required: requiredWhen('needsOutdoorPower', true), visible: visibleWhen('needsOutdoorPower', true), fullWidth: true },
      { key: 'smallEquipmentOnly', label: '是否有自備器材', kind: 'choice', required: () => electricityCapabilities.value.requiresSelfSuppliedEquipmentSelection, visible: context => electricityCapabilities.value.supportsSelfSuppliedEquipment && getValueByPath(context.sectionData, 'needsElectricity') === true },
      { key: 'smallEquipmentList', label: '自備器材清單', required: context => electricityCapabilities.value.supportsSelfSuppliedEquipment && getValueByPath(context.sectionData, 'smallEquipmentOnly') === true, visible: context => electricityCapabilities.value.supportsSelfSuppliedEquipment && getValueByPath(context.sectionData, 'smallEquipmentOnly') === true, complete: completeEquipment, format: formatEquipment, fullWidth: true },
    ],
  },
  {
    key: 'vehicle',
    path: 'vehicle',
    label: '車輛進出',
    fields: [
      { key: 'needsVehicleAccess', label: '是否需要車輛進出園區', kind: 'choice', required: true },
      { key: 'vehicleRules', label: '車輛進出規定確認', required: requiredWhen('needsVehicleAccess', true), visible: visibleWhen('needsVehicleAccess', true), complete: completeVehicleRules, format: formatVehicleRules, fullWidth: true },
      { key: 'responsiblePerson', label: '車輛負責人員', required: requiredWhen('needsVehicleAccess', true), visible: visibleWhen('needsVehicleAccess', true) },
      { key: 'contactPhone', label: '聯絡電話', required: requiredWhen('needsVehicleAccess', true), visible: visibleWhen('needsVehicleAccess', true) },
      { key: 'licensePlates', label: '車牌號碼', required: requiredWhen('needsVehicleAccess', true), visible: visibleWhen('needsVehicleAccess', true), complete: completeLicensePlates, format: formatLicensePlates, fullWidth: true },
    ],
  },
  {
    key: 'fireProtection',
    path: 'fire-protection',
    label: '消防防護計畫',
    fields: [
      { key: 'activityName', label: '活動名稱' },
      { key: 'activityLocation', label: '活動地點' },
      {
        key: 'evacuationPlanFileId',
        label: '消防防護計畫檔案',
        kind: 'file',
        required: () => !isFireProtectionPlanExempt(basicInfo.value),
        visible: () => !isFireProtectionPlanExempt(basicInfo.value),
      },
    ],
  },
  {
    key: 'fireIsolation',
    path: 'fire-isolation',
    label: '消防隔離需求',
    fields: [
      { key: 'needsFireIsolation', label: '是否需要消防隔離', kind: 'choice', required: true },
      { key: 'activityName', label: '活動名稱', visible: visibleWhen('needsFireIsolation', true) },
      { key: 'activityLocation', label: '活動地點', visible: visibleWhen('needsFireIsolation', true) },
      { key: 'siteManager.name', label: '現場負責人姓名', required: requiredWhen('needsFireIsolation', true), visible: visibleWhen('needsFireIsolation', true) },
      { key: 'siteManager.phone', label: '現場負責人手機號碼', required: requiredWhen('needsFireIsolation', true), visible: visibleWhen('needsFireIsolation', true) },
      { key: 'isolationSchedules', label: '各場地消防隔離時段', kind: 'fireIsolationSchedules', required: requiredWhen('needsFireIsolation', true), visible: visibleWhen('needsFireIsolation', true), complete: areFireIsolationSchedulesComplete, format: formatFireIsolationSchedules, fullWidth: true },
      { key: 'hasWoodwork', label: '是否有木作施工', kind: 'yesNo', required: requiredWhen('needsFireIsolation', true), visible: visibleWhen('needsFireIsolation', true) },
      { key: 'woodworkFloorProtection', label: '木作施工地面保護確認', kind: 'confirmation', required: requiredWhen('hasWoodwork', 'yes'), visible: visibleWhen('hasWoodwork', 'yes') },
      { key: 'hasSmokeEffects', label: '是否使用特效煙霧', kind: 'yesNo', required: requiredWhen('needsFireIsolation', true), visible: visibleWhen('needsFireIsolation', true) },
      { key: 'smokeEffectFireExtinguisher', label: '特效煙霧滅火器配置確認', kind: 'confirmation', required: requiredWhen('hasSmokeEffects', 'yes'), visible: visibleWhen('hasSmokeEffects', 'yes') },
      { key: 'reasons', label: '啟動消防隔離原因', format: formatFireReasons, visible: visibleWhen('needsFireIsolation', true), fullWidth: true },
      { key: 'safetyResponsibility', label: '消防隔離期間安全責任確認', kind: 'confirmation', required: requiredWhen('needsFireIsolation', true), visible: visibleWhen('needsFireIsolation', true), fullWidth: true },
    ],
  },
  {
    key: 'outdoor',
    path: 'outdoor',
    label: '戶外場地',
    fields: [
      { key: 'hasOutdoorInstallations', label: '是否有戶外裝置', kind: 'yesNo', required: true },
      { key: 'outdoorDescriptionFileId', label: '戶外裝置意象說明', kind: 'file', required: requiredWhen('hasOutdoorInstallations', 'yes'), visible: visibleWhen('hasOutdoorInstallations', 'yes') },
      { key: 'outdoorCanvasIsBreathable', label: '透風帆布確認', kind: 'confirmation', visible: visibleWhen('hasOutdoorInstallations', 'yes') },
      { key: 'hasOutdoorTent', label: '是否於戶外搭設帳篷', kind: 'yesNo', required: true },
      { key: 'tentPermitScreenshotFileId', label: '臨時展演場所申請截圖', kind: 'file', visible: visibleWhen('hasOutdoorTent', 'yes') },
      { key: 'tentPermitDocumentFileId', label: '臨時展演場所許可文件', kind: 'file', visible: visibleWhen('hasOutdoorTent', 'yes') },
      { key: 'heightOver2m', label: '戶外裝置高度是否超過 2 公尺', kind: 'yesNo', required: true },
      { key: 'structuralSafetyCertFileId', label: '結構安全證明文件', kind: 'file', required: requiredWhen('heightOver2m', 'yes'), visible: visibleWhen('heightOver2m', 'yes') },
      { key: 'typhoonCooperation', label: '颱風應變配合確認', kind: 'confirmation', required: true, fullWidth: true },
    ],
  },
  {
    key: 'inspection',
    path: 'inspection',
    label: '場地檢查',
    fields: [
      { key: 'venueHandoverTime', label: '場地點交時間', kind: 'dateTime' },
      { key: 'outdoorHandoverTime', label: '戶外裝置位置點交時間', kind: 'dateTime', visible: () => hasOutdoorInstallations.value },
      { key: 'equipmentPickupTime', label: '領取設備時間', kind: 'dateTime' },
      { key: 'powerConnectionTime', label: '接電時間', kind: 'dateTime' },
      { key: 'networkConnectionTime', label: '接網路時間', kind: 'dateTime' },
      { key: 'safetyInspectionTime', label: '場地安檢時間', kind: 'dateTime' },
      { key: 'networkDisconnectTime', label: '斷網路時間', kind: 'dateTime' },
      { key: 'powerDisconnectTime', label: '斷電時間', kind: 'dateTime' },
      { key: 'equipmentReturnTime', label: '歸還設備時間', kind: 'dateTime' },
      { key: 'venueReturnTime', label: '場地點回時間', kind: 'dateTime' },
    ],
  },
]

const previewSections = computed<PreviewSection[]>(() => {
  return sectionDefinitions
    .filter(section => section.key !== 'outdoor' || hasOutdoorVenue.value)
    .map((section) => {
      const context = sectionContext(section.key)
      const fields = section.fields.filter(field => !field.visible || field.visible(context))
      const requiredFields = fields.filter(field => isFieldRequired(field, context))
      const completedFields = requiredFields.filter(field => isFieldComplete(field, context))
      const progress = requiredFields.length > 0
        ? Math.round((completedFields.length / requiredFields.length) * 100)
        : 100
      return {
        ...section,
        data: context.sectionData,
        fields,
        progress,
        complete: completedFields.length === requiredFields.length,
      }
    })
})

const incompleteSections = computed(() => previewSections.value.filter(section => !section.complete))
const allSectionsComplete = computed(() => previewSections.value.length > 0 && incompleteSections.value.length === 0)
const canSubmit = computed(() => allSectionsComplete.value && !formLocked.value)

function isSectionLocked(path: string) {
  const sectionLock = application.value?.sectionLocks?.[path]
  return typeof sectionLock === 'boolean' ? sectionLock : formLocked.value
}

function collectFileIds(value: unknown, parentKey = '', ids = new Set<string>()) {
  if (Array.isArray(value)) {
    if (parentKey.endsWith('FileIds')) {
      value.forEach((item) => {
        if (typeof item === 'string' && item.trim()) ids.add(item)
      })
    } else {
      value.forEach(item => collectFileIds(item, parentKey, ids))
    }
    return ids
  }

  if (!isRecord(value)) return ids
  Object.entries(value).forEach(([key, item]) => {
    if (key.endsWith('FileId') && typeof item === 'string' && item.trim()) ids.add(item)
    else collectFileIds(item, key, ids)
  })
  return ids
}

const applicationFileIds = computed(() => [...collectFileIds(application.value)])

async function loadFileMetadata() {
  if (!import.meta.client || attachmentsPurged.value || applicationFileIds.value.length === 0) return

  const entries = await Promise.all(applicationFileIds.value.map(async (fileId) => {
    try {
      const metadata = await $fetch<FileMetadata>(`/api/files/${fileId}`)
      return [fileId, metadata] as const
    } catch {
      return [fileId, { fileId }] as const
    }
  }))
  fileMetadata.value = Object.fromEntries(entries)
}

onMounted(loadFileMetadata)
watch(applicationFileIds, loadFileMetadata, { deep: true })

function normalizeFileIds(value: unknown) {
  if (typeof value === 'string' && value.trim()) return [value]
  return Array.isArray(value)
    ? value.filter((fileId): fileId is string => typeof fileId === 'string' && fileId.trim().length > 0)
    : []
}

function fileLabel(fileId: string) {
  const metadata = fileMetadata.value[fileId]
  return metadata?.name ?? metadata?.filename ?? '檢視已上傳檔案'
}

async function openFile(fileId: string) {
  try {
    const metadata = fileMetadata.value[fileId] ?? await $fetch<FileMetadata>(`/api/files/${fileId}`)
    fileMetadata.value[fileId] = metadata
    const url = metadata.url ?? metadata.downloadUrl
    if (!url) throw new Error('找不到檔案連結')
    window.open(url, '_blank', 'noopener,noreferrer')
  } catch (error: any) {
    notificationStore.add('error', '無法開啟檔案', error?.data?.message ?? error?.message ?? '取得檔案資訊失敗')
  }
}

async function submitApplication() {
  if (!canSubmit.value) return

  isSubmitting.value = true
  try {
    const submitted = await $fetch<SubmitApplicationResponse>(
      `/api/applications/${applicationId.value}/submit`,
      { method: 'POST' },
    )

    application.value = {
      ...application.value,
      status: submitted.status,
      submittedAt: submitted.submittedAt,
      formLocked: true,
    }
    showConfirm.value = false
    notificationStore.add('success', '申請已送出', '您的申請專案已送出')

    try {
      await refreshApplication()
    } catch (refreshError) {
      console.error('Failed to refresh the submitted application.', refreshError)
    }

    await nextTick()
    if (import.meta.client) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  } catch (error: any) {
    notificationStore.add('error', '送出失敗', error?.data?.message ?? '請確認所有必填資料均已完成。')
  } finally {
    isSubmitting.value = false
    showConfirm.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">申請資料確認</h1>
        <p class="mt-1 text-sm text-gray-500">
          請確認以下申請資料；未完成的區段與必填項目會以紅框標示。
        </p>
      </div>
      <div class="shrink-0 rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
        <p class="text-xs font-medium text-gray-500">申請狀態</p>
        <div class="mt-1 flex items-center gap-2">
          <span
            class="h-2.5 w-2.5 rounded-full"
            :class="applicationStatusClasses.dot"
          />
          <span
            class="text-sm font-semibold"
            :class="applicationStatusClasses.text"
          >
            {{ applicationStatusLabel }}
          </span>
        </div>
      </div>
    </header>

    <div
      v-if="attachmentsPurged"
      class="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-amber-800"
      role="status"
    >
      <LucideArchiveX class="mt-0.5 h-5 w-5 shrink-0" />
      <p class="font-semibold">{{ attachmentsPurgeMessage }}</p>
    </div>

    <div
      v-if="isSubmitted && formLocked"
      class="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-emerald-800"
      role="status"
      aria-live="polite"
    >
      <LucideCircleCheck class="mt-0.5 h-5 w-5 shrink-0" />
      <div>
        <p class="font-semibold">您的申請專案已送出</p>
        <p class="mt-1 text-sm text-emerald-700">申請資料已進入後續審核流程。</p>
        <p class="mt-1 text-sm text-emerald-700">
          此申請已送出，目前僅能查看資料；如需修改，請等待維運人員重新開放對應區段。
        </p>
      </div>
    </div>

    <div
      v-if="isSubmitted && !formLocked"
      class="flex items-start gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-4 text-orange-800"
      role="status"
      aria-live="polite"
    >
      <LucideRotateCcw class="mt-0.5 h-5 w-5 shrink-0" />
      <div>
        <p class="font-semibold">表單已重新開放</p>
        <p class="mt-1 text-sm text-orange-700">請修改維運單位開放的區塊，完成後再次送出，案件會回到審核中。</p>
      </div>
    </div>

    <div v-if="fetchStatus === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else-if="application">
      <div
        v-if="incompleteSections.length > 0"
        class="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
      >
        <LucideCircleAlert class="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p class="font-semibold">尚有 {{ incompleteSections.length }} 個區段未完成</p>
          <p class="mt-1 text-red-700">
            {{ incompleteSections.map(section => section.label).join('、') }}。請完成紅框項目後再送出申請。
          </p>
        </div>
      </div>

      <div class="space-y-5">
        <section
          v-for="section in previewSections"
          :key="section.key"
          class="overflow-hidden rounded-xl border-2 bg-white shadow-sm transition-colors"
          :class="section.complete ? 'border-gray-200' : 'border-red-400'"
        >
          <div
            class="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            :class="section.complete ? 'border-gray-100 bg-gray-50/70' : 'border-red-100 bg-red-50'"
          >
            <div class="flex items-center gap-3">
              <span
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                :class="section.complete ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'"
              >
                <LucideCheck v-if="section.complete" class="h-5 w-5" />
                <LucideX v-else class="h-5 w-5" />
              </span>
              <div>
                <h2 class="font-semibold text-gray-900">{{ section.label }}</h2>
                <p
                  class="mt-0.5 text-xs font-medium"
                  :class="section.complete ? 'text-emerald-700' : 'text-red-700'"
                >
                  {{ section.complete ? '已完成' : `未完成（${section.progress}%）` }}
                </p>
              </div>
            </div>
            <NuxtLink
              :to="`/apply/${applicationId}/${section.path}`"
              class="inline-flex items-center gap-1 self-start text-sm font-medium text-teal-700 hover:text-teal-800 sm:self-auto"
            >
              {{ isSectionLocked(section.path) ? '查看資料' : section.complete ? '查看或修改' : '前往填寫' }}
              <LucideArrowRight class="h-4 w-4" />
            </NuxtLink>
          </div>

          <div class="space-y-5 p-5">
            <div
              v-for="fieldGroup in groupPreviewFields(section.fields)"
              :key="fieldGroup.key"
            >
              <h3
                v-if="fieldGroup.label"
                class="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800"
              >
                <span class="h-4 w-1 rounded-full bg-teal-600" />
                {{ fieldGroup.label }}
              </h3>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div
                  v-for="field in fieldGroup.fields"
                  :key="field.key"
                  class="rounded-lg border px-4 py-3"
                  :class="[
                    field.fullWidth ? 'sm:col-span-2' : '',
                    fieldIsMissing(field, sectionContext(section.key))
                      ? 'border-red-400 bg-red-50 ring-1 ring-red-100'
                      : 'border-gray-200 bg-gray-50',
                  ]"
                >
                  <div class="flex items-start justify-between gap-3">
                    <p class="text-xs font-medium text-gray-500">
                      {{ field.label }}
                      <span v-if="isFieldRequired(field, sectionContext(section.key))" class="text-red-600">*</span>
                    </p>
                    <span
                      v-if="fieldIsMissing(field, sectionContext(section.key))"
                      class="shrink-0 text-xs font-semibold text-red-700"
                    >
                      未完成
                    </span>
                  </div>

                  <div v-if="field.kind === 'file' && !attachmentsPurged" class="mt-2">
                    <button
                      v-for="fileId in normalizeFileIds(fieldValue(field, sectionContext(section.key)))"
                      :key="fileId"
                      type="button"
                      class="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-800 hover:underline"
                      @click="openFile(fileId)"
                    >
                      <LucidePaperclip class="h-4 w-4" />
                      {{ fileLabel(fileId) }}
                    </button>
                    <p
                      v-if="normalizeFileIds(fieldValue(field, sectionContext(section.key))).length === 0"
                      class="text-sm font-medium"
                      :class="fieldIsMissing(field, sectionContext(section.key)) ? 'text-red-700' : 'text-gray-500'"
                    >
                      {{ isFieldRequired(field, sectionContext(section.key)) ? '尚未上傳' : '未提供（非必填）' }}
                    </p>
                  </div>

                  <p
                    v-else-if="field.kind === 'file' && attachmentsPurged"
                    class="mt-2 text-sm font-medium text-amber-700"
                  >
                    {{ attachmentsPurgeMessage }}
                  </p>

                  <div v-else-if="field.kind === 'fileList' && !attachmentsPurged" class="mt-2 flex flex-wrap gap-2">
                    <button
                      v-for="fileId in normalizeFileIds(fieldValue(field, sectionContext(section.key)))"
                      :key="fileId"
                      type="button"
                      class="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1.5 text-sm font-medium text-teal-700 ring-1 ring-gray-200 hover:text-teal-800"
                      @click="openFile(fileId)"
                    >
                      <LucidePaperclip class="h-4 w-4" />
                      {{ fileLabel(fileId) }}
                    </button>
                    <p
                      v-if="normalizeFileIds(fieldValue(field, sectionContext(section.key))).length === 0"
                      class="text-sm font-medium text-gray-500"
                    >
                      未提供（非必填）
                    </p>
                  </div>

                  <p
                    v-else-if="field.kind === 'fileList' && attachmentsPurged"
                    class="mt-2 text-sm font-medium text-amber-700"
                  >
                    {{ attachmentsPurgeMessage }}
                  </p>

                  <div v-else-if="field.kind === 'fireIsolationSchedules'" class="mt-3 grid gap-3 lg:grid-cols-2">
                    <article
                      v-for="schedule in fireIsolationScheduleEntries(fieldValue(field, sectionContext(section.key)))"
                      :key="schedule.key"
                      class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
                    >
                      <header class="flex items-center gap-2.5 border-b border-teal-100 bg-teal-50/70 px-3.5 py-2.5">
                        <span class="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 ring-1 ring-teal-100">
                          <LucideMapPin class="size-3.5" />
                        </span>
                        <h4 class="text-sm font-semibold text-gray-900">{{ schedule.venueName }}</h4>
                        <span class="ml-auto text-xs text-gray-500">{{ schedule.periods.length }} 個時段</span>
                      </header>

                      <ol v-if="schedule.periods.length" class="divide-y divide-gray-100 px-3.5">
                        <li
                          v-for="period in schedule.periods"
                          :key="period.key"
                          class="grid grid-cols-[auto_1fr] items-center gap-3 py-2.5"
                        >
                          <span class="rounded-md bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-600">
                            {{ period.label }}
                          </span>
                          <span class="text-sm font-medium tabular-nums text-gray-800">{{ period.value }}</span>
                        </li>
                      </ol>
                      <p v-else class="px-3.5 py-3 text-sm font-medium text-red-700">尚未填寫隔離時段</p>
                    </article>

                    <p
                      v-if="fireIsolationScheduleEntries(fieldValue(field, sectionContext(section.key))).length === 0"
                      class="text-sm font-medium text-red-700 lg:col-span-2"
                    >
                      尚未填寫各場地的消防隔離時段
                    </p>
                  </div>

                  <p
                    v-else
                    class="mt-2 whitespace-pre-line text-sm font-medium leading-6"
                    :class="fieldIsMissing(field, sectionContext(section.key)) ? 'text-red-700' : 'text-gray-900'"
                  >
                    {{ displayValue(field, sectionContext(section.key)) }}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div v-if="!formLocked" class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <template v-if="!allSectionsComplete">
          <h2 class="text-lg font-semibold text-gray-900">請先完成所有必填資料</h2>
          <p class="mt-2 text-sm text-gray-500">
            「送出申請」按鈕會在基本資料至場地檢查全部完成後顯示。
          </p>
        </template>

        <template v-if="canSubmit">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 class="text-lg font-semibold text-gray-900">資料已完整，可以送出申請</h2>
              <p class="mt-1 text-sm text-gray-500">送出後，申請將進入園區審核流程。</p>
            </div>
            <button
              type="button"
              class="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-700 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800"
              @click="showConfirm = true"
            >
              <LucideSend class="h-4 w-4" />
              送出申請
            </button>
          </div>
        </template>
      </div>

      <Teleport to="body">
        <Transition name="modal-fade">
          <div v-if="showConfirm" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div class="modal-panel mx-4 w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
              <h3 class="text-lg font-semibold text-gray-900">確認送出申請</h3>
              <p class="mt-2 text-sm text-gray-600">
                送出後申請將進入審核流程。請確認以上資料均正確無誤。
              </p>
              <div class="mt-5 flex justify-end gap-3">
                <button
                  type="button"
                  class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  @click="showConfirm = false"
                >
                  取消
                </button>
                <button
                  type="button"
                  :disabled="isSubmitting"
                  class="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                  @click="submitApplication"
                >
                  <LucideLoader2 v-if="isSubmitting" class="h-4 w-4 animate-spin" />
                  確認送出
                </button>
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>
    </template>

    <div v-else class="rounded-xl border border-red-200 bg-red-50 px-5 py-8 text-center text-sm text-red-700">
      無法載入申請資料，請重新整理頁面後再試。
    </div>
  </div>
</template>
