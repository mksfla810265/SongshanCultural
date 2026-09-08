<script setup lang="ts">
import { buildDeviceEstimates, deviceLabel } from '~~/shared/utils/power-estimates'
import { useForm, useField, useFieldArray } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { electricitySchema, type ElectricityForm, type PowerEstimate } from '~~/shared/schemas'
import { getVenueById, normalizeVenueId } from '~~/shared/constants/venues'
import {
  calculateSmallEquipmentAmps,
  calculateSmallEquipmentTotalAmps,
  formatAmps,
  resolveSmallEquipmentPower,
} from '~~/shared/utils/electricity-equipment'
import { calculateElectricityCompletionPercent } from '~~/shared/utils/electricity-progress'
import type { FileInfo } from '~/components/form/FileUpload.vue'

interface VenuePowerSupply {
  sourceKey: string
  id: string
  type: 'power_supply_panel' | 'power_supply_box' | 'outlet' | string
  equipmentName: string
  supplyLabel: string
  voltage: string | null
  specification: string | null
  maxAvailablePower: string | null
  connector: string | null
  dimensions: string | null
  notes: string | null
  sourceVenueName: string
}

interface VenuePowerSupplyGroup {
  venueId: string
  venueName: string
  hasPowerSupplies: boolean
  hasLargeAmericanQuickConnector: boolean
  hasWallOutlet: boolean
  supplies: VenuePowerSupply[]
}

interface VenuePowerSupplyResponse {
  venues: VenuePowerSupplyGroup[]
}

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()

const { data: existing } = await useFetch(`/api/applications/${applicationId}/electricity`)
const { data: basicInfo } = await useFetch(`/api/applications/${applicationId}/basic-info`)
const { data: powerSupplyData } = await useFetch<VenuePowerSupplyResponse>(`/api/applications/${applicationId}/venue-power-supplies`)

const validationSchema = toTypedSchema(electricitySchema)

const defaultValues: ElectricityForm = {
  needsElectricity: null,
  electricianName: '',
  electricianPhone: '',
  electricianLicenseFileId: '',
  estimatedPowerAmps: undefined,
  maxBreakerSpec: '',
  phaseR: undefined,
  phaseS: undefined,
  phaseT: undefined,
  powerEstimates: [],
  needs24Hour: null,
  has24HourBreaker: false,
  equipment24Hour: '',
  needsOutdoorPower: null,
  hasOutdoorBreakerAndRCD: false,
  outdoorEquipment: '',
  smallEquipmentOnly: null,
  smallEquipmentList: [],
}

const phaseDefinitions = [
  { key: 'phaseR', label: 'R相預估用電量' },
  { key: 'phaseS', label: 'S相預估用電量' },
  { key: 'phaseT', label: 'T相預估用電量' },
] as const

const LARGE_AMERICAN_QUICK_CONNECTOR = '大美規快速接頭'

function getBasicInfoValue(key: string) {
  return (basicInfo.value as Record<string, any> | null)?.[key] ?? ''
}

function getVenueName(venueId: string) {
  return getVenueById(venueId)?.name || venueId
}

function getSelectedVenueIds() {
  const venueIds = getBasicInfoValue('venueIds')
  return Array.isArray(venueIds)
    ? [...new Set((venueIds as string[]).map(normalizeVenueId).filter(Boolean))]
    : []
}

function getPowerSupplyGroup(venueId: string) {
  return (powerSupplyData.value?.venues ?? [])
    .find(group => normalizeVenueId(group.venueId) === normalizeVenueId(venueId))
}

function hasLargeAmericanQuickConnector(group: VenuePowerSupplyGroup | undefined) {
  return group?.hasLargeAmericanQuickConnector
    ?? group?.supplies.some(supply => supply.connector?.trim() === LARGE_AMERICAN_QUICK_CONNECTOR)
    ?? false
}

function buildExpectedPowerEstimates(saved: PowerEstimate[] = []): PowerEstimate[] {
  if (!powerSupplyData.value) return saved
  return buildDeviceEstimates(
    (powerSupplyData.value.venues ?? []).filter(group => getSelectedVenueIds().includes(normalizeVenueId(group.venueId))),
    saved,
  )
}

function estimateDeviceLabel(venue: VenuePowerSupplyGroup, estimate: PowerEstimate) {
  const index = venue.supplies.filter(s => s.connector?.trim() === LARGE_AMERICAN_QUICK_CONNECTOR)
    .findIndex(s => s.sourceKey === estimate.sourceKey)
  return index < 0 ? '舊場地預估，尚未指定設備' : deviceLabel(index)
}

function assignLegacyEstimate(index: number, event: Event) {
  const sourceKey = (event.target as HTMLSelectElement).value
  const legacy = values.powerEstimates?.[index]
  if (!legacy || !sourceKey) return
  const target = values.powerEstimates?.find(item => item.venueId === legacy.venueId && item.sourceKey === sourceKey)
  if (!target || [target.breakerAmps, target.phaseR, target.phaseS, target.phaseT].some(v => v != null)) {
    notificationStore.add('warning', '無法指定', '目標設備已有填寫資料，請先確認並清空後再指定。')
    return
  }
  setFieldValue('powerEstimates', (values.powerEstimates ?? []).filter((_, i) => i !== index).map(item =>
    item === target ? { ...item, breakerAmps: legacy.breakerAmps, phaseR: legacy.phaseR, phaseS: legacy.phaseS, phaseT: legacy.phaseT } : item,
  ))
}

function normalizeElectricityValues(input: unknown): ElectricityForm {
  const source = input as Partial<ElectricityForm> | null
  const merged = {
    ...defaultValues,
    ...(source ?? {}),
  }

  return {
    ...merged,
    electricianName: merged.electricianName ?? '',
    electricianPhone: merged.electricianPhone ?? '',
    electricianLicenseFileId: merged.electricianLicenseFileId ?? '',
    maxBreakerSpec: merged.maxBreakerSpec ?? '',
    equipment24Hour: merged.equipment24Hour ?? '',
    outdoorEquipment: merged.outdoorEquipment ?? '',
    powerEstimates: buildExpectedPowerEstimates(source?.powerEstimates ?? []),
    smallEquipmentList: (source?.smallEquipmentList ?? []).map((item) => {
      const apiItem = item as typeof item & { powerSpec?: string | null }
      const resolvedPower = resolveSmallEquipmentPower(apiItem)

      return {
        name: item?.name ?? '',
        quantity: item?.quantity,
        wattage: item?.wattage ?? resolvedPower.wattage ?? undefined,
        voltage: item?.voltage ?? resolvedPower.voltage ?? undefined,
        notes: item?.notes ?? '',
      }
    }),
  }
}

function normalizeNumber<T>(value: T) {
  return value === '' || value === null ? undefined : value
}

function cleanElectricityPayload(data: ElectricityForm): ElectricityForm {
  return {
    ...data,
    electricianName: data.electricianName?.trim() ?? '',
    electricianPhone: data.electricianPhone?.trim() ?? '',
    electricianLicenseFileId: data.electricianLicenseFileId ?? '',
    maxBreakerSpec: data.maxBreakerSpec?.trim() ?? '',
    estimatedPowerAmps: normalizeNumber(data.estimatedPowerAmps) as number | undefined,
    phaseR: normalizeNumber(data.phaseR) as number | undefined,
    phaseS: normalizeNumber(data.phaseS) as number | undefined,
    phaseT: normalizeNumber(data.phaseT) as number | undefined,
    powerEstimates: (data.powerEstimates ?? []).map(item => ({
      ...item,
      breakerAmps: normalizeNumber(item.breakerAmps) ?? null,
      phaseR: normalizeNumber(item.phaseR) ?? null,
      phaseS: normalizeNumber(item.phaseS) ?? null,
      phaseT: normalizeNumber(item.phaseT) ?? null,
    })),
    equipment24Hour: data.equipment24Hour?.trim() ?? '',
    outdoorEquipment: data.outdoorEquipment?.trim() ?? '',
    smallEquipmentList: (data.smallEquipmentList ?? []).map(item => ({
      name: item.name?.trim() ?? '',
      quantity: normalizeNumber(item.quantity) as number | undefined,
      wattage: normalizeNumber(item.wattage) as number | undefined,
      voltage: normalizeNumber(item.voltage) as number | undefined,
      notes: item.notes?.trim() ?? '',
    })),
  }
}

const { handleSubmit, values, setFieldValue } = useForm<ElectricityForm>({
  validationSchema,
  initialValues: normalizeElectricityValues(existing.value),
})

const needsElectricity = useField<boolean | null>('needsElectricity')
const electricianName = useField<string>('electricianName')
const electricianPhone = useField<string>('electricianPhone')
const electricianLicenseFileId = useField<string>('electricianLicenseFileId')

const needs24Hour = useField<boolean | null>('needs24Hour')
const has24HourBreaker = useField<boolean>('has24HourBreaker')
const equipment24Hour = useField<string>('equipment24Hour')

const needsOutdoorPower = useField<boolean | null>('needsOutdoorPower')
const hasOutdoorBreakerAndRCD = useField<boolean>('hasOutdoorBreakerAndRCD')
const outdoorEquipment = useField<string>('outdoorEquipment')

const smallEquipmentOnly = useField<boolean | null>('smallEquipmentOnly')
const { fields: equipmentFields, push: pushEquipment, remove: removeEquipment } = useFieldArray('smallEquipmentList')

const venuePowerSupplyGroups = computed<VenuePowerSupplyGroup[]>(() => {
  const apiGroups = powerSupplyData.value?.venues ?? []
  const apiMap = new Map(apiGroups.map(group => [normalizeVenueId(group.venueId), group]))

  return getSelectedVenueIds().map((venueId) => {
    const group = apiMap.get(venueId)

    return {
      venueId,
      venueName: group?.venueName || getVenueName(venueId),
      hasPowerSupplies: (group?.supplies.length ?? 0) > 0,
      hasLargeAmericanQuickConnector: hasLargeAmericanQuickConnector(group),
      hasWallOutlet: group?.hasWallOutlet ?? group?.supplies.some(supply =>
        supply.type === 'outlet' || supply.connector?.trim() === '壁插',
      ) ?? false,
      supplies: group?.supplies ?? [],
    }
  })
})

const quickConnectorVenueGroups = computed(() =>
  venuePowerSupplyGroups.value.filter(group => group.hasLargeAmericanQuickConnector),
)
const requiresElectricianAndPowerEstimates = computed(() =>
  quickConnectorVenueGroups.value.length > 0,
)
const requiresSelfSuppliedEquipmentSelection = computed(() =>
  venuePowerSupplyGroups.value.some(group => group.hasWallOutlet),
)
const supportsSelfSuppliedEquipment = computed(() =>
  requiresElectricianAndPowerEstimates.value
  || requiresSelfSuppliedEquipmentSelection.value,
)

const electricityProgressData = computed(() => ({
  needsElectricity: values.needsElectricity,
  electricianName: values.electricianName,
  electricianPhone: values.electricianPhone,
  electricianLicenseFileId: values.electricianLicenseFileId,
  powerEstimates: (values.powerEstimates ?? []).map(item => ({
    breakerAmps: item.breakerAmps,
    phaseR: item.phaseR,
    phaseS: item.phaseS,
    phaseT: item.phaseT,
  })),
  needs24Hour: values.needs24Hour,
  has24HourBreaker: values.has24HourBreaker,
  equipment24Hour: values.equipment24Hour,
  needsOutdoorPower: values.needsOutdoorPower,
  hasOutdoorBreakerAndRCD: values.hasOutdoorBreakerAndRCD,
  outdoorEquipment: values.outdoorEquipment,
  smallEquipmentOnly: values.smallEquipmentOnly,
  requiresElectricianAndPowerEstimates: requiresElectricianAndPowerEstimates.value,
  requiresSelfSuppliedEquipmentSelection: requiresSelfSuppliedEquipmentSelection.value,
  supportsSelfSuppliedEquipment: supportsSelfSuppliedEquipment.value,
  smallEquipmentList: (values.smallEquipmentList ?? []).map(item => ({
    name: item.name,
    quantity: item.quantity,
    wattage: item.wattage,
    voltage: item.voltage,
  })),
}))

const liveStepperProgress = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${applicationId}`,
  () => ({}),
)

watch(
  electricityProgressData,
  (electricityData) => {
    liveStepperProgress.value = {
      ...liveStepperProgress.value,
      electricity: electricityData,
    }
  },
  { deep: true, immediate: true },
)

const completionPercent = computed(() =>
  calculateElectricityCompletionPercent(electricityProgressData.value),
)

const electricityNoticeItems = [
  '本園區電力供應皆為交流電源60Hz，接頭均為大美快速接頭。',
  '本園區僅提供電源供申請單位使用，申請單位應委由專業電氣承裝業之電氣技術人員本人（檢附証照影本及有效日期）負責線路配置，申請單位就自設之線路及設備，負用電安全之責。',
  '依據電工法規第59條規定，如有由屋內引至屋外裝設之插座分路，應按規定施行接地外，並在電路上或該等設備之適當處所裝設漏電斷路器。',
  '園區管理單位將依活動性質及配電方式，判定是否要求申請單位進行「電力全載用電測試」。',
  '「電力全載用電測試」由電力使用人檢附執照之合格電氣人員現場檢測，實際用電由園區管理人員填寫。',
  '如有使用「配電箱」及「變壓器」請於設備周圍設置防護措施以維護人員安全，外接電力需加裝「無熔絲開關」，過載保護裝置需小於或等於場地最大可用電力。',
  '其他未盡事宜，請依循「電工法規及勞工安全衛生規定」。',
]

watch(
  () => [basicInfo.value, powerSupplyData.value],
  () => setFieldValue('powerEstimates', buildExpectedPowerEstimates(values.powerEstimates ?? [])),
  { deep: true },
)

function getVenuePowerEstimates(venueId: string) {
  return (values.powerEstimates ?? [])
    .map((estimate, index) => ({ estimate, index }))
    .filter(({ estimate }) => normalizeVenueId(estimate.venueId) === normalizeVenueId(venueId))
}

function updatePowerEstimatePhase(
  index: number,
  phase: 'phaseR' | 'phaseS' | 'phaseT',
  event: Event,
) {
  const rawValue = (event.target as HTMLInputElement).value
  const phaseAmps = rawValue === '' ? undefined : Number(rawValue)
  const powerEstimates = (values.powerEstimates ?? []).map((estimate, estimateIndex) =>
    estimateIndex === index ? { ...estimate, [phase]: phaseAmps } : estimate,
  )

  setFieldValue('powerEstimates', powerEstimates)
}

function updatePowerEstimateBreaker(index: number, event: Event) {
  const rawValue = (event.target as HTMLInputElement).value
  const breakerAmps = rawValue === '' ? undefined : Number(rawValue)
  const powerEstimates = (values.powerEstimates ?? []).map((estimate, estimateIndex) =>
    estimateIndex === index ? { ...estimate, breakerAmps } : estimate,
  )

  setFieldValue('powerEstimates', powerEstimates)
}

function parseAvailableAmps(value: string | null | undefined) {
  const match = value?.replaceAll(',', '').match(/(\d+(?:\.\d+)?)\s*A/i)
  if (!match) return undefined

  const amps = Number(match[1])
  return Number.isFinite(amps) ? amps : undefined
}

function getDeviceMaxAvailableAmps(venue: VenuePowerSupplyGroup, estimate: PowerEstimate) {
  return parseAvailableAmps(venue.supplies.find(s => s.sourceKey === estimate.sourceKey)?.maxAvailablePower)
}

function validatePowerEstimateBreaker(index: number, venue: VenuePowerSupplyGroup) {
  const breakerAmps = values.powerEstimates?.[index]?.breakerAmps
  const estimate = values.powerEstimates?.[index]
  const maxAvailableAmps = estimate ? getDeviceMaxAvailableAmps(venue, estimate) : undefined
  if (isMissingNumber(breakerAmps) || maxAvailableAmps === undefined) return
  if (Number(breakerAmps) <= maxAvailableAmps) return

  const powerEstimates = (values.powerEstimates ?? []).map((estimate, estimateIndex) =>
    estimateIndex === index ? { ...estimate, breakerAmps: undefined } : estimate,
  )
  setFieldValue('powerEstimates', powerEstimates)
  notificationStore.add(
    'warning',
    '超過場地最大可用電力',
    `${venue.venueName}的無熔絲開關規格不可超過 ${maxAvailableAmps} A，已清除輸入值。`,
    7000,
  )
}

function displayPowerSupplyValue(value: string | null | undefined) {
  return value?.trim() || '未提供'
}

function getIncompleteEquipmentFields(item: {
  name?: string | null
  quantity?: unknown
  wattage?: unknown
  voltage?: unknown
}) {
  const fields: string[] = []

  if (!item.name?.trim()) fields.push('設備名稱')
  if (!isPositiveInteger(item.quantity)) fields.push('數量')
  if (!isPositiveNumber(item.wattage)) fields.push('瓦數')
  if (!isPositiveNumber(item.voltage)) fields.push('支援電壓')

  return fields
}

function addEquipment() {
  const incompleteRows = (values.smallEquipmentList ?? [])
    .map((item, index) => ({
      index,
      fields: getIncompleteEquipmentFields(item),
    }))
    .filter(item => item.fields.length > 0)

  if (incompleteRows.length > 0) {
    notificationStore.add(
      'warning',
      '無法新增設備',
      [
        '請先填妥現有器材的必填資料：',
        ...incompleteRows.map(item => `第 ${item.index + 1} 筆：${item.fields.join('、')}`),
      ].join('\n'),
      7000,
    )
    return
  }

  pushEquipment({
    name: '',
    quantity: undefined,
    wattage: undefined,
    voltage: undefined,
    notes: '',
  })
}

function removeEquipmentRow(index: number) {
  removeEquipment(index)
}

const smallEquipmentTotalAmps = computed(() =>
  calculateSmallEquipmentTotalAmps(values.smallEquipmentList ?? []),
)

async function resolveFileInfo(file: FileInfo) {
  if (!file.id) return file
  const metadata = await $fetch<FileInfo & { filename?: string }>(`/api/files/${file.id}`)
  return {
    ...file,
    ...metadata,
    name: metadata.name ?? metadata.filename ?? file.name,
  }
}

async function openPdfPreview(file: FileInfo) {
  try {
    const previewFile = await resolveFileInfo(file)
    if (previewFile.mimeType !== 'application/pdf' && !previewFile.name.toLowerCase().endsWith('.pdf')) {
      notificationStore.add('warning', '無法預覽', '目前僅支援 PDF 檔案預覽。', 5000)
      return
    }
    if (!previewFile.url) {
      notificationStore.add('warning', '無法預覽', '找不到可預覽的檔案連結。', 5000)
      return
    }
    window.open(previewFile.url, '_blank', 'noopener,noreferrer')
  } catch (error: any) {
    notificationStore.add('error', '無法預覽', error?.data?.message || '取得檔案資訊失敗。', 5000)
  }
}

async function downloadUploadedFile(file: FileInfo) {
  try {
    const targetFile = await resolveFileInfo(file)
    const downloadUrl = targetFile.downloadUrl ?? targetFile.url
    if (!downloadUrl) {
      notificationStore.add('warning', '無法下載', '找不到可下載的檔案連結。', 5000)
      return
    }
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = targetFile.name
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    link.remove()
  } catch (error: any) {
    notificationStore.add('error', '無法下載', error?.data?.message || '取得檔案資訊失敗。', 5000)
  }
}

function isMissingNumber(value: unknown) {
  return value === undefined || value === null || value === ''
}

function isPositiveNumber(value: unknown) {
  if (isMissingNumber(value)) return false

  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) && number > 0
}

function isPositiveInteger(value: unknown) {
  if (!isPositiveNumber(value)) return false

  return Number.isInteger(Number(value))
}

function uniqueList(items: string[]) {
  return [...new Set(items.filter(Boolean))]
}

function formatItems(items: string[]) {
  return uniqueList(items).join('、')
}

function getPowerEstimateLabel(item: PowerEstimate, index: number) {
  return item.venueName || `第 ${index + 1} 筆`
}

function getElectricityValidationMessages(data: ElectricityForm) {
  const payload = cleanElectricityPayload(data)
  const messages: string[] = []

  if (!payload.needsElectricity) return messages

  if (requiresElectricianAndPowerEstimates.value) {
    const electricianMissing: string[] = []
    if (!payload.electricianName) electricianMissing.push('姓名')
    if (!payload.electricianPhone) electricianMissing.push('聯絡電話')
    if (!payload.electricianLicenseFileId) electricianMissing.push('證明文件')
    if (electricianMissing.length > 0) {
      messages.push(`電氣技師資料：${formatItems(electricianMissing)}。`)
    }
  }

  if (payload.needs24Hour) {
    const missing: string[] = []
    if (!payload.has24HourBreaker) missing.push('斷路器確認')
    if (!payload.equipment24Hour) missing.push('設備說明')
    if (missing.length > 0) messages.push(`24 小時用電：${formatItems(missing)}。`)
  }

  if (payload.needsOutdoorPower) {
    const missing: string[] = []
    if (!payload.hasOutdoorBreakerAndRCD) missing.push('斷路器與漏電斷路器確認')
    if (!payload.outdoorEquipment) missing.push('設備說明')
    if (missing.length > 0) messages.push(`戶外用電：${formatItems(missing)}。`)
  }

  if (requiresSelfSuppliedEquipmentSelection.value && typeof payload.smallEquipmentOnly !== 'boolean') {
    messages.push('自備器材規格清單：請選擇是否有自備器材。')
  }

  if (supportsSelfSuppliedEquipment.value && payload.smallEquipmentOnly) {
    const equipment = payload.smallEquipmentList ?? []
    if (equipment.length === 0) {
      messages.push('自備器材規格清單：請新增至少一筆器材資料。')
    } else {
      const equipmentMessages = equipment
        .map((item, index) => {
          const missing = getIncompleteEquipmentFields(item)

          return missing.length > 0
            ? `- 第 ${index + 1} 筆：${formatItems(missing)}`
            : ''
        })
        .filter(Boolean)

      if (equipmentMessages.length > 0) {
        messages.push([
          '自備器材規格清單：請補齊下列資料。',
          ...equipmentMessages,
        ].join('\n'))
      }
    }
  }

  return uniqueList(messages)
}

function showRequiredNotification(messages: string[]) {
  const visibleMessages = uniqueList(messages)
  if (visibleMessages.length === 0) return

  notificationStore.add(
    'warning',
    '用電申請尚未完成',
    ['請補齊以下項目：', ...visibleMessages].join('\n'),
    9000,
  )
}

function isRawValidationMessage(message: string) {
  return /expected|received|required|invalid|nan/i.test(message)
}

function getFriendlyValidationMessage(message: string) {
  const trimmed = message.trim()
  if (!trimmed) return ''
  if (isRawValidationMessage(trimmed)) {
    return '部分欄位格式不正確，請確認必填欄位已填寫完整。'
  }
  return /[。！？.!?]$/.test(trimmed) ? trimmed : `${trimmed}。`
}

function getApiValidationMessages(error: any) {
  const errors = error?.data?.errors
  if (!errors || typeof errors !== 'object') return ['資料暫時無法儲存，請稍後再試。']

  const messages = Object.values(errors)
    .flatMap((item) => Array.isArray(item) ? item : [item])
    .filter((item): item is string => typeof item === 'string' && item.length > 0)
    .map(getFriendlyValidationMessage)

  return uniqueList(messages).length > 0
    ? uniqueList(messages)
    : ['資料暫時無法儲存，請確認欄位後再試。']
}

function getFieldLabel(path: string) {
  const powerEstimateMatch = path.match(/^powerEstimates\[(\d+)]\.(breakerAmps|phaseR|phaseS|phaseT)$/)
  if (powerEstimateMatch) {
    const index = Number(powerEstimateMatch[1])
    if (powerEstimateMatch[2] === 'breakerAmps') {
      const estimate = values.powerEstimates?.[index]
      return `${estimate ? getPowerEstimateLabel(estimate, index) : `第 ${index + 1} 筆`} 預計配置無熔絲開關規格`
    }
    const phase = phaseDefinitions.find(item => item.key === powerEstimateMatch[2])
    const estimate = values.powerEstimates?.[index]
    return `${estimate ? getPowerEstimateLabel(estimate, index) : `第 ${index + 1} 筆`} ${phase?.label ?? ''}`
  }

  const labels: Record<string, string> = {
    needsElectricity: '本活動是否有用電需求',
    electricianName: '電氣技師姓名',
    electricianPhone: '電氣技師聯絡電話',
    electricianLicenseFileId: '電氣技師證明文件',
    needs24Hour: '是否需要 24 小時用電',
    equipment24Hour: '24 小時用電設備說明',
    needsOutdoorPower: '是否需要戶外用電',
    outdoorEquipment: '戶外用電設備說明',
    smallEquipmentOnly: '是否有自備器材',
  }

  return labels[path] ?? ''
}

function getClientValidationMessages(errors: Record<string, string | undefined>) {
  const fields = uniqueList(Object.keys(errors).map(getFieldLabel).filter(Boolean))
  if (fields.length > 0) return [`請確認以下欄位：${formatItems(fields)}。`]

  const messages = Object.values(errors)
    .filter((message): message is string => typeof message === 'string' && message.length > 0)
    .map(getFriendlyValidationMessage)

  return uniqueList(messages).length > 0
    ? uniqueList(messages)
    : ['請確認必填欄位是否已填寫完整。']
}

async function saveFn(data: ElectricityForm, validateStep = false) {
  await $fetch(`/api/applications/${applicationId}/electricity${validateStep ? '?validate=1' : ''}`, {
    method: 'PUT',
    body: cleanElectricityPayload(data),
  })
}

const { isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as ElectricityForm),
  saveFn,
})

const onSubmit = handleSubmit(
  async (formValues) => {
    const messages = getElectricityValidationMessages(formValues)
    if (messages.length > 0) {
      showRequiredNotification(messages)
      return
    }

    try {
      await saveFn(formValues, true)
      await navigateTo(`/apply/${applicationId}/fire-protection`)
    } catch (error) {
      console.error('[electricity] submit failed:', error)
      showRequiredNotification(getApiValidationMessages(error))
    }
  },
  ({ errors }) => {
    showRequiredNotification(getClientValidationMessages(errors))
  },
)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="flex items-center gap-3 text-2xl font-bold text-gray-900">
          用電申請
          <span
            class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="completionPercent >= 100 ? 'bg-success/10 text-success' : 'bg-secondary-100 text-secondary-700'"
          >
            {{ completionPercent }}%
          </span>
        </h1>
        <p class="mt-1 text-sm text-gray-500">請依活動場地填寫用電需求與各相預估用電量。</p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="isSaving" class="text-xs text-gray-400">儲存中...</span>
        <span v-else-if="lastSavedAt" class="text-xs text-gray-400">已自動儲存</span>
        <button
          type="button"
          class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
          :disabled="isSaving"
          @click="saveNow"
        >
          儲存
        </button>
      </div>
    </div>

    <form class="space-y-6" @submit.prevent="onSubmit">
      <FormSection title="用電需求" access-key="electricity.demand">
        <fieldset>
          <legend class="text-sm font-medium text-gray-700">
            本活動有用電需求
            <span class="text-error">*</span>
          </legend>
          <div class="mt-3 flex flex-wrap gap-6">
            <label class="flex cursor-pointer items-center gap-2 text-gray-700">
              <input
                v-model="needsElectricity.value.value"
                type="radio"
                name="needsElectricity"
                :value="true"
                required
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm font-medium">是</span>
            </label>

            <label class="flex cursor-pointer items-center gap-2 text-gray-700">
              <input
                v-model="needsElectricity.value.value"
                type="radio"
                name="needsElectricity"
                :value="false"
                required
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm font-medium">否</span>
            </label>
          </div>
          <p v-if="needsElectricity.errorMessage.value" class="mt-2 text-sm text-error">
            {{ needsElectricity.errorMessage.value }}
          </p>
        </fieldset>
      </FormSection>

      <ConditionalField :visible="needsElectricity.value.value === true">
        <div class="space-y-6">
        <FormSection
          v-if="requiresElectricianAndPowerEstimates"
          title="電氣技師資料"
          access-key="electricity.electrician"
        >
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField label="電氣技師姓名" name="electricianName" required>
              <input
                v-model="electricianName.value.value"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請填寫姓名"
              />
            </FormField>

            <FormField label="電氣技師聯絡電話" name="electricianPhone" required>
              <input
                v-model="electricianPhone.value.value"
                type="tel"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請填寫聯絡電話"
              />
            </FormField>
          </div>

          <FormField label="電氣技師證明文件" name="electricianLicenseFileId" required>
            <FileUpload
              v-model="electricianLicenseFileId.value.value"
              :application-id="applicationId"
              accept=".pdf,.jpg,.png"
              label="上傳電氣技師證明文件"
              @preview="openPdfPreview"
              @download="downloadUploadedFile"
            />
          </FormField>
        </FormSection>

        <FormSection
          v-if="requiresElectricianAndPowerEstimates"
          title="場地電源設備"
          access-key="electricity.estimates"
        >
          <div class="space-y-5">
            <section
              v-for="venue in quickConnectorVenueGroups"
              :key="venue.venueId"
              class="overflow-hidden rounded-xl border border-gray-200 bg-white"
            >
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-4 py-3">
                <div>
                  <h3 class="font-semibold text-gray-900">{{ venue.venueName }}</h3>
                </div>
                <span
                  class="rounded-full px-2.5 py-1 text-xs font-medium"
                  :class="venue.hasPowerSupplies ? 'bg-teal-100 text-teal-700' : 'bg-amber-100 text-amber-700'"
                >
                  {{ venue.hasPowerSupplies ? `${venue.supplies.length} 項電源設備` : '無電源設備' }}
                </span>
              </div>

              <div class="space-y-5 p-4">
                <div v-if="venue.hasPowerSupplies" class="space-y-5">
                  <details class="group overflow-hidden rounded-lg border border-gray-200 bg-white">
                    <summary class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm [&::-webkit-details-marker]:hidden">
                      <span class="font-semibold text-gray-800">電源設備明細</span>
                      <span class="flex items-center gap-2 text-xs font-medium text-gray-500">
                        {{ venue.supplies.length }} 項
                        <LucideChevronDown class="h-4 w-4 transition-transform group-open:rotate-180" />
                      </span>
                    </summary>

                    <div class="overflow-hidden border-t border-gray-200">
                      <table class="w-full table-fixed text-left text-sm">
                      <colgroup>
                        <col class="w-[32%]" />
                        <col class="w-[14%]" />
                        <col class="w-[14%]" />
                        <col class="w-[18%]" />
                        <col class="w-[22%]" />
                      </colgroup>
                      <thead class="bg-teal-50 text-xs text-teal-800">
                        <tr>
                          <th class="px-3 py-2.5 font-semibold">電源設備</th>
                          <th class="px-3 py-2.5 font-semibold">電壓</th>
                          <th class="px-3 py-2.5 font-semibold">規格</th>
                          <th class="px-3 py-2.5 font-semibold">最大可用電力</th>
                          <th class="px-3 py-2.5 font-semibold">接頭</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-gray-100">
                        <tr v-for="supply in venue.supplies" :key="supply.id" class="align-top">
                          <td class="break-words px-3 py-3">
                            <p class="font-medium text-gray-800">{{ supply.supplyLabel }}</p>
                            <p class="mt-0.5 break-words text-xs text-gray-500">{{ supply.equipmentName }}</p>
                            <p v-if="supply.dimensions" class="mt-0.5 break-words text-xs text-gray-500">尺寸：{{ supply.dimensions }}</p>
                          </td>
                          <td class="break-words px-3 py-3 text-gray-700">{{ displayPowerSupplyValue(supply.voltage) }}</td>
                          <td class="break-words px-3 py-3 text-gray-700">{{ displayPowerSupplyValue(supply.specification) }}</td>
                          <td class="break-words px-3 py-3 font-medium text-gray-800">{{ displayPowerSupplyValue(supply.maxAvailablePower) }}</td>
                          <td class="break-words px-3 py-3 text-gray-700">{{ displayPowerSupplyValue(supply.connector) }}</td>
                        </tr>
                      </tbody>
                      </table>
                    </div>
                  </details>

                  <div class="overflow-hidden rounded-xl border border-teal-200 bg-gradient-to-br from-teal-50/80 to-white">
                    <div class="border-b border-teal-100 px-4 py-4 sm:px-5">
                      <h4 class="text-sm font-bold text-gray-900">預估用電量（以下欄位皆為選填）</h4>
                    </div>

                    <div
                      v-for="({ estimate, index }) in getVenuePowerEstimates(venue.venueId)"
                      :key="estimate.key"
                      class="space-y-4 border-b border-teal-100 p-4 last:border-b-0 sm:p-5"
                    >
                      <h5 class="font-bold text-teal-900">{{ estimateDeviceLabel(venue, estimate) }}<span v-if="estimate.sourceKey">（上限 {{ getDeviceMaxAvailableAmps(venue, estimate) ?? '未提供' }} A）</span></h5>
                      <select v-if="!estimate.sourceKey" class="rounded border p-2" aria-label="指定舊預估的電源設備" @change="assignLegacyEstimate(index, $event)">
                        <option value="">請選擇要套用的設備</option>
                        <option v-for="supply in venue.supplies.filter(s => s.connector?.trim() === LARGE_AMERICAN_QUICK_CONNECTOR)" :key="supply.sourceKey" :value="supply.sourceKey">{{ supply.supplyLabel }}</option>
                      </select>
                      <FormField
                        label="預計配置無熔絲開關規格"
                        :name="`powerEstimates[${index}].breakerAmps`"
                      >
                        <div class="relative max-w-sm">
                          <input
                            :value="estimate.breakerAmps ?? ''"
                            type="number"
                            min="0"
                            :max="getDeviceMaxAvailableAmps(venue, estimate)"
                            step="0.1"
                            class="w-full rounded-lg border border-gray-300 px-3 py-2.5 pr-10 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                            placeholder="請填寫無熔絲開關規格"
                            @input="updatePowerEstimateBreaker(index, $event)"
                            @blur="validatePowerEstimateBreaker(index, venue)"
                          />
                          <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-gray-400">A</span>
                        </div>
                      </FormField>

                      <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
                        <FormField
                          v-for="phase in phaseDefinitions"
                          :key="phase.key"
                          :label="phase.label"
                          :name="`powerEstimates[${index}].${phase.key}`"
                        >
                          <div class="relative">
                            <input
                              :value="estimate[phase.key] ?? ''"
                              type="number"
                              min="0"
                              step="0.1"
                              class="w-full rounded-lg border border-gray-300 px-3 py-2.5 pr-10 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                              :placeholder="phase.label"
                              @input="updatePowerEstimatePhase(index, phase.key, $event)"
                            />
                            <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-gray-400">A</span>
                          </div>
                        </FormField>
                      </div>
                    </div>
                  </div>
                </div>

                <div v-else class="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  此場地無電源設備。
                </div>
              </div>
            </section>
          </div>
        </FormSection>

        <FormSection
          v-if="supportsSelfSuppliedEquipment"
          title="自備器材規格清單"
          access-key="electricity.small-equipment"
        >
          <fieldset>
            <legend class="text-sm font-medium text-gray-700">
              是否有自備器材
              <span v-if="requiresSelfSuppliedEquipmentSelection" class="text-error">*</span>
              <span v-else class="text-xs font-normal text-gray-500">（選填）</span>
            </legend>
            <div class="mt-3 flex flex-wrap gap-6">
              <label class="flex cursor-pointer items-center gap-2 text-gray-700">
                <input
                  v-model="smallEquipmentOnly.value.value"
                  type="radio"
                  name="smallEquipmentOnly"
                  :value="true"
                  :required="requiresSelfSuppliedEquipmentSelection"
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm font-medium">是</span>
              </label>

              <label class="flex cursor-pointer items-center gap-2 text-gray-700">
                <input
                  v-model="smallEquipmentOnly.value.value"
                  type="radio"
                  name="smallEquipmentOnly"
                  :value="false"
                  :required="requiresSelfSuppliedEquipmentSelection"
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm font-medium">否</span>
              </label>
            </div>
            <p v-if="smallEquipmentOnly.errorMessage.value" class="mt-2 text-sm text-error">
              {{ smallEquipmentOnly.errorMessage.value }}
            </p>
          </fieldset>

          <ConditionalField :visible="smallEquipmentOnly.value.value === true">
            <div class="mt-4 space-y-4">
              <div class="flex justify-end">
                <p class="text-sm font-medium text-gray-600" aria-live="polite">
                  目前清單總安培數
                  <span class="ml-2 text-lg font-bold text-teal-700">
                    {{ formatAmps(smallEquipmentTotalAmps) }} A
                  </span>
                </p>
              </div>

              <div class="overflow-x-auto">
                <table class="min-w-[760px] w-full text-sm">
                  <thead>
                    <tr class="border-b border-gray-200 text-left text-gray-600">
                      <th class="min-w-40 pb-2 pr-2 font-medium">設備名稱 <span class="text-error">*</span></th>
                      <th class="w-24 pb-2 pr-2 font-medium">數量 <span class="text-error">*</span></th>
                      <th class="w-32 pb-2 pr-2 font-medium">瓦數（W） <span class="text-error">*</span></th>
                      <th class="w-36 pb-2 pr-2 font-medium">支援電壓（V） <span class="text-error">*</span></th>
                      <th class="w-32 pb-2 pr-2 font-medium">安培數（A）</th>
                      <th class="w-10 pb-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    <template
                      v-for="(field, index) in equipmentFields"
                      :key="field.key"
                    >
                      <tr>
                        <td class="pt-3 pr-2">
                          <input
                            v-model="field.value.name"
                            type="text"
                            class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                            placeholder="設備名稱"
                          />
                        </td>
                        <td class="pt-3 pr-2">
                          <input
                            v-model.number="field.value.quantity"
                            type="number"
                            min="1"
                            step="1"
                            class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                            placeholder="數量"
                          />
                        </td>
                        <td class="pt-3 pr-2">
                          <input
                            v-model.number="field.value.wattage"
                            type="number"
                            min="0.01"
                            step="0.01"
                            class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                            placeholder="瓦數(W)"
                          />
                        </td>
                        <td class="pt-3 pr-2">
                          <input
                            v-model.number="field.value.voltage"
                            type="number"
                            min="0.01"
                            step="0.01"
                            class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                            placeholder="電壓(V)"
                          />
                        </td>
                        <td class="pt-3 pr-2 font-semibold text-teal-700">
                          {{
                            calculateSmallEquipmentAmps(field.value) === null
                              ? '—'
                              : `${formatAmps(calculateSmallEquipmentAmps(field.value) ?? 0)} A`
                          }}
                        </td>
                        <td class="pt-3 text-right align-middle">
                          <button
                            type="button"
                            class="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-500"
                            @click="removeEquipmentRow(index)"
                          >
                            <LucideTrash2 class="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                      <tr class="border-b border-gray-100">
                        <td colspan="6" class="pb-3 pt-2">
                          <label class="flex items-center gap-3">
                            <span class="shrink-0 text-sm font-medium text-gray-600">備註</span>
                            <input
                              v-model="field.value.notes"
                              type="text"
                              class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                              placeholder="備註"
                            />
                          </label>
                        </td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                class="flex items-center gap-2 rounded-lg border border-dashed border-gray-300 px-4 py-2 text-sm text-gray-500 transition-colors hover:border-teal-400 hover:text-teal-600"
                @click="addEquipment"
              >
                <LucidePlus class="h-4 w-4" />
                新增設備
              </button>
            </div>
          </ConditionalField>
        </FormSection>

        <FormSection title="24 小時用電" access-key="electricity.twenty-four-hour">
          <fieldset>
            <legend class="text-sm font-medium text-gray-700">
              是否需要 24 小時用電
              <span class="text-error">*</span>
            </legend>
            <div class="mt-3 flex flex-wrap gap-6">
              <label class="flex cursor-pointer items-center gap-2 text-gray-700">
                <input
                  v-model="needs24Hour.value.value"
                  type="radio"
                  name="needs24Hour"
                  :value="true"
                  required
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm font-medium">是</span>
              </label>

              <label class="flex cursor-pointer items-center gap-2 text-gray-700">
                <input
                  v-model="needs24Hour.value.value"
                  type="radio"
                  name="needs24Hour"
                  :value="false"
                  required
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm font-medium">否</span>
              </label>
            </div>
            <p v-if="needs24Hour.errorMessage.value" class="mt-2 text-sm text-error">
              {{ needs24Hour.errorMessage.value }}
            </p>
          </fieldset>

          <ConditionalField :visible="needs24Hour.value.value === true">
            <div class="mt-4 space-y-4">
              <label class="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <input
                  v-model="has24HourBreaker.value.value"
                  type="checkbox"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-amber-800">
                  場地將配置24H用電設備，配合園區規範將配置獨立迴路安裝「無熔絲開關」。
                  <span class="text-error">*</span>
                </span>
              </label>

              <FormField label="24 小時用電設備說明" name="equipment24Hour" required>
                <textarea
                  v-model="equipment24Hour.value.value"
                  rows="2"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="請說明設備名稱、數量與用途"
                />
              </FormField>
            </div>
          </ConditionalField>
        </FormSection>

        <FormSection title="戶外用電" access-key="electricity.outdoor-power">
          <fieldset>
            <legend class="text-sm font-medium text-gray-700">
              是否需要戶外用電
              <span class="text-error">*</span>
            </legend>
            <div class="mt-3 flex flex-wrap gap-6">
              <label class="flex cursor-pointer items-center gap-2 text-gray-700">
                <input
                  v-model="needsOutdoorPower.value.value"
                  type="radio"
                  name="needsOutdoorPower"
                  :value="true"
                  required
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm font-medium">是</span>
              </label>

              <label class="flex cursor-pointer items-center gap-2 text-gray-700">
                <input
                  v-model="needsOutdoorPower.value.value"
                  type="radio"
                  name="needsOutdoorPower"
                  :value="false"
                  required
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm font-medium">否</span>
              </label>
            </div>
            <p v-if="needsOutdoorPower.errorMessage.value" class="mt-2 text-sm text-error">
              {{ needsOutdoorPower.errorMessage.value }}
            </p>
          </fieldset>

          <ConditionalField :visible="needsOutdoorPower.value.value === true">
            <div class="mt-4 space-y-4">
              <label class="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <input
                  v-model="hasOutdoorBreakerAndRCD.value.value"
                  type="checkbox"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-amber-800">
                  場地將配置戶外用電設備，配合園區規範將配置獨立迴路安裝「無熔絲開關」及「漏電斷路器」。
                  <span class="text-error">*</span>
                </span>
              </label>

              <FormField label="戶外用電設備說明" name="outdoorEquipment" required>
                <textarea
                  v-model="outdoorEquipment.value.value"
                  rows="2"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="請說明戶外用電設備與防護方式"
                />
              </FormField>
            </div>
          </ConditionalField>
        </FormSection>

        <FormSection title="注意事項" :collapsible="false">
          <div class="-mt-1">
            <ol class="divide-y divide-neutral-100">
              <li
                v-for="(item, index) in electricityNoticeItems"
                :key="item"
                class="flex items-start gap-3 py-4 first:pt-0 last:pb-0"
              >
                <span class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-700 ring-1 ring-inset ring-teal-100">
                  {{ index + 1 }}
                </span>
                <p class="min-w-0 flex-1 text-sm leading-6 text-neutral-700">
                  {{ item }}
                </p>
              </li>
            </ol>
          </div>
        </FormSection>
        </div>
      </ConditionalField>

    </form>
  </div>
</template>
