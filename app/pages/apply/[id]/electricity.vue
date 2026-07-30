<script setup lang="ts">
import { useForm, useField, useFieldArray } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { electricitySchema, type ElectricityForm, type PowerEstimate } from '~~/shared/schemas'
import { getVenueById, normalizeVenueId } from '~~/shared/constants/venues'
import { calculateElectricityCompletionPercent } from '~~/shared/utils/electricity-progress'
import type { FileInfo } from '~/components/form/FileUpload.vue'

interface VenuePowerSupply {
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
  needs24Hour: false,
  has24HourBreaker: false,
  equipment24Hour: '',
  needsOutdoorPower: false,
  hasOutdoorBreakerAndRCD: false,
  outdoorEquipment: '',
  purposes: {
    stageLighting: false,
    exhibitionLighting: false,
    exhibitPower: false,
    hairStyling: false,
    videoStreaming: false,
    catering: false,
    other: '',
  },
  smallEquipmentOnly: false,
  smallEquipmentList: [],
  cableFixedToWall: false,
}

const periodDefinitions = [
  { key: 'moveIn', label: '進場', start: 'moveInStartDate', end: 'moveInEndDate' },
  { key: 'activity', label: '活動', start: 'activityStartDate', end: 'activityEndDate' },
  { key: 'moveOut', label: '撤場', start: 'moveOutStartDate', end: 'moveOutEndDate' },
] as const

function getBasicInfoValue(key: string) {
  return (basicInfo.value as Record<string, any> | null)?.[key] ?? ''
}

function getVenueName(venueId: string) {
  return getVenueById(venueId)?.name || venueId
}

function formatDateRange(start?: string, end?: string) {
  if (!start && !end) return ''
  if (start && end && start !== end) return `${start} ~ ${end}`
  return start || end || ''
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

function buildExpectedPowerEstimates(saved: PowerEstimate[] = []) {
  const savedMap = new Map(saved.map(item => [item.key, item]))

  return getSelectedVenueIds()
    .filter(venueId => (getPowerSupplyGroup(venueId)?.supplies.length ?? 0) > 0)
    .flatMap((venueId) => periodDefinitions.map((period) => {
      const key = `${venueId}:${period.key}`
      const savedItem = savedMap.get(key)

      return {
        key,
        venueId,
        venueName: getPowerSupplyGroup(venueId)?.venueName || getVenueName(venueId),
        period: period.key,
        periodLabel: period.label,
        startDate: getBasicInfoValue(period.start),
        endDate: getBasicInfoValue(period.end),
        estimatedPowerAmps: savedItem?.estimatedPowerAmps,
        maxBreakerSpec: savedItem?.maxBreakerSpec ?? '',
        phaseR: savedItem?.phaseR,
        phaseS: savedItem?.phaseS,
        phaseT: savedItem?.phaseT,
      }
    }))
}

function normalizeElectricityValues(input: unknown): ElectricityForm {
  const source = input as Partial<ElectricityForm> | null
  const merged = {
    ...defaultValues,
    ...(source ?? {}),
    purposes: {
      ...defaultValues.purposes,
      ...(source?.purposes ?? {}),
    },
  }

  return {
    ...merged,
    electricianName: merged.electricianName ?? '',
    electricianPhone: merged.electricianPhone ?? '',
    electricianLicenseFileId: merged.electricianLicenseFileId ?? '',
    maxBreakerSpec: merged.maxBreakerSpec ?? '',
    equipment24Hour: merged.equipment24Hour ?? '',
    outdoorEquipment: merged.outdoorEquipment ?? '',
    purposes: {
      ...merged.purposes,
      other: merged.purposes.other ?? '',
    },
    powerEstimates: buildExpectedPowerEstimates(source?.powerEstimates ?? []),
    smallEquipmentList: (source?.smallEquipmentList ?? []).map(item => ({
      name: item?.name ?? '',
      quantity: item?.quantity,
      powerSpec: item?.powerSpec ?? '',
      dimensions: item?.dimensions ?? '',
      notes: item?.notes ?? '',
    })),
  }
}

function normalizeNumber(value: unknown) {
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
      estimatedPowerAmps: normalizeNumber(item.estimatedPowerAmps) as number | undefined,
      maxBreakerSpec: item.maxBreakerSpec?.trim() ?? '',
      phaseR: normalizeNumber(item.phaseR) as number | undefined,
      phaseS: normalizeNumber(item.phaseS) as number | undefined,
      phaseT: normalizeNumber(item.phaseT) as number | undefined,
    })),
    equipment24Hour: data.equipment24Hour?.trim() ?? '',
    outdoorEquipment: data.outdoorEquipment?.trim() ?? '',
    purposes: {
      ...data.purposes,
      other: data.purposes?.other?.trim() ?? '',
    },
    smallEquipmentList: (data.smallEquipmentList ?? []).map(item => ({
      name: item.name?.trim() ?? '',
      quantity: normalizeNumber(item.quantity) as number | undefined,
      powerSpec: item.powerSpec?.trim() ?? '',
      dimensions: item.dimensions?.trim() ?? '',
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

const needs24Hour = useField<boolean>('needs24Hour')
const has24HourBreaker = useField<boolean>('has24HourBreaker')
const equipment24Hour = useField<string>('equipment24Hour')

const needsOutdoorPower = useField<boolean>('needsOutdoorPower')
const hasOutdoorBreakerAndRCD = useField<boolean>('hasOutdoorBreakerAndRCD')
const outdoorEquipment = useField<string>('outdoorEquipment')

const purposeStageLighting = useField<boolean>('purposes.stageLighting')
const purposeExhibitionLighting = useField<boolean>('purposes.exhibitionLighting')
const purposeExhibitPower = useField<boolean>('purposes.exhibitPower')
const purposeHairStyling = useField<boolean>('purposes.hairStyling')
const purposeVideoStreaming = useField<boolean>('purposes.videoStreaming')
const purposeCatering = useField<boolean>('purposes.catering')
const purposeOther = useField<string>('purposes.other')

const smallEquipmentOnly = useField<boolean>('smallEquipmentOnly')
const { fields: equipmentFields, push: pushEquipment, remove: removeEquipment } = useFieldArray('smallEquipmentList')
const cableFixedToWall = useField<boolean>('cableFixedToWall')

const electricityProgressData = computed(() => ({
  needsElectricity: values.needsElectricity,
  electricianName: values.electricianName,
  electricianPhone: values.electricianPhone,
  electricianLicenseFileId: values.electricianLicenseFileId,
  powerEstimates: (values.powerEstimates ?? []).map(item => ({
    estimatedPowerAmps: item.estimatedPowerAmps,
  })),
  needs24Hour: values.needs24Hour,
  has24HourBreaker: values.has24HourBreaker,
  equipment24Hour: values.equipment24Hour,
  needsOutdoorPower: values.needsOutdoorPower,
  hasOutdoorBreakerAndRCD: values.hasOutdoorBreakerAndRCD,
  outdoorEquipment: values.outdoorEquipment,
  smallEquipmentOnly: values.smallEquipmentOnly,
  smallEquipmentList: (values.smallEquipmentList ?? []).map(item => ({
    name: item.name,
    quantity: item.quantity,
    powerSpec: item.powerSpec,
    dimensions: item.dimensions,
  })),
  cableFixedToWall: values.cableFixedToWall,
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

const purposeItems = [
  { field: purposeStageLighting, label: '舞台燈光' },
  { field: purposeExhibitionLighting, label: '展場照明' },
  { field: purposeExhibitPower, label: '展品用電' },
  { field: purposeHairStyling, label: '妝髮設備' },
  { field: purposeVideoStreaming, label: '影音直播' },
  { field: purposeCatering, label: '餐飲設備' },
]

const electricityNoticeItems = [
  '本園區電力供應皆為交流電源60Hz，接頭均為大美快速接頭。',
  '本園區僅提供電源供申請單位使用，申請單位應委由專業電氣承裝業之電氣技術人員本人（檢附証照影本及有效日期）負責線路配置，申請單位就自設之線路及設備，負用電安全之責。',
  '依據電工法規第59條規定，如有由屋內引至屋外裝設之插座分路，應按規定施行接地外，並在電路上或該等設備之適當處所裝設漏電斷路器。',
  '園區管理單位將依活動性質及配電方式，判定是否要求申請單位進行「電力全載用電測試」。',
  '「電力全載用電測試」由電力使用人檢附執照之合格電氣人員現場檢測，實際用電由園區管理人員填寫。',
  '如有使用「配電箱」及「變壓器」請於設備周圍設置防護措施以維護人員安全，外接電力需加裝「無熔絲開關」，過載保護裝置需小於或等於場地最大可用電力。',
  '其他未盡事宜，請依循「電工法規及勞工安全衛生規定」。',
]

const venuePowerSupplyGroups = computed<VenuePowerSupplyGroup[]>(() => {
  const apiGroups = powerSupplyData.value?.venues ?? []
  const apiMap = new Map(apiGroups.map(group => [normalizeVenueId(group.venueId), group]))

  return getSelectedVenueIds().map((venueId) => {
    const group = apiMap.get(venueId)

    return {
      venueId,
      venueName: group?.venueName || getVenueName(venueId),
      hasPowerSupplies: (group?.supplies.length ?? 0) > 0,
      supplies: group?.supplies ?? [],
    }
  })
})

const hasBasicInfoVenueSlots = computed(() => venuePowerSupplyGroups.value.length > 0)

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

function updatePowerEstimateAmps(index: number, event: Event) {
  const rawValue = (event.target as HTMLInputElement).value
  const estimatedPowerAmps = rawValue === '' ? undefined : Number(rawValue)
  const powerEstimates = (values.powerEstimates ?? []).map((estimate, estimateIndex) =>
    estimateIndex === index ? { ...estimate, estimatedPowerAmps } : estimate,
  )

  setFieldValue('powerEstimates', powerEstimates)
}

function displayPowerSupplyValue(value: string | null | undefined) {
  return value?.trim() || '未提供'
}

function addEquipment() {
  pushEquipment({ name: '', quantity: undefined, powerSpec: '', dimensions: '', notes: '' })
}

function removeEquipmentRow(index: number) {
  removeEquipment(index)
}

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

function uniqueList(items: string[]) {
  return [...new Set(items.filter(Boolean))]
}

function formatItems(items: string[]) {
  return uniqueList(items).join('、')
}

function getPowerEstimateLabel(item: PowerEstimate, index: number) {
  return [item.venueName, item.periodLabel].filter(Boolean).join(' ') || `第 ${index + 1} 筆`
}

function getElectricityValidationMessages(data: ElectricityForm) {
  const payload = cleanElectricityPayload(data)
  const messages: string[] = []

  if (!payload.needsElectricity) return messages

  const electricianMissing: string[] = []
  if (!payload.electricianName) electricianMissing.push('姓名')
  if (!payload.electricianPhone) electricianMissing.push('聯絡電話')
  if (!payload.electricianLicenseFileId) electricianMissing.push('證明文件')
  if (electricianMissing.length > 0) {
    messages.push(`電氣技師資料：${formatItems(electricianMissing)}。`)
  }

  const powerEstimateMessages = (payload.powerEstimates ?? [])
    .map((item, index) => isMissingNumber(item.estimatedPowerAmps)
      ? `- ${getPowerEstimateLabel(item, index)}：預估用電量（安培）`
      : '')
    .filter(Boolean)

  if (powerEstimateMessages.length > 0) {
    messages.push([
      '預估用電量：請補齊下列場地時段。',
      ...powerEstimateMessages,
    ].join('\n'))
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

  if (payload.smallEquipmentOnly) {
    const equipment = payload.smallEquipmentList ?? []
    if (equipment.length === 0) {
      messages.push('少量電氣設備：請新增至少一筆設備資料。')
    } else {
      const equipmentMessages = equipment
        .map((item, index) => {
          const missing: string[] = []
          if (!item.name) missing.push('設備名稱')
          if (isMissingNumber(item.quantity)) missing.push('數量')
          if (!item.powerSpec) missing.push('電力規格')
          if (!item.dimensions) missing.push('尺寸')

          return missing.length > 0
            ? `- 第 ${index + 1} 筆：${formatItems(missing)}`
            : ''
        })
        .filter(Boolean)

      if (equipmentMessages.length > 0) {
        messages.push([
          '少量電氣設備：請補齊下列資料。',
          ...equipmentMessages,
        ].join('\n'))
      }
    }
  }

  if (!payload.cableFixedToWall) messages.push('用電規則確認：請勾選確認。')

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
  const powerEstimateMatch = path.match(/^powerEstimates\[(\d+)]\.estimatedPowerAmps$/)
  if (powerEstimateMatch) {
    const index = Number(powerEstimateMatch[1])
    const estimate = values.powerEstimates?.[index]
    return `${estimate ? getPowerEstimateLabel(estimate, index) : `預估用電量第 ${index + 1} 筆`} 預估用電量（安培）`
  }

  const labels: Record<string, string> = {
    needsElectricity: '本活動是否有用電需求',
    electricianName: '電氣技師姓名',
    electricianPhone: '電氣技師聯絡電話',
    electricianLicenseFileId: '電氣技師證明文件',
    equipment24Hour: '24 小時用電設備說明',
    outdoorEquipment: '戶外用電設備說明',
    cableFixedToWall: '用電規則確認',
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
        <p class="mt-1 text-sm text-gray-500">請依活動場地與時段填寫用電需求。</p>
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
        <FormSection title="電氣技師資料" access-key="electricity.electrician">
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

        <FormSection title="場地電源設備" access-key="electricity.estimates">
          <p v-if="!hasBasicInfoVenueSlots" class="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            請先於基本資料選擇申請場地。
          </p>

          <div v-else class="space-y-5">
            <section
              v-for="venue in venuePowerSupplyGroups"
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
                  <div class="overflow-x-auto rounded-lg border border-gray-200">
                    <table class="min-w-[760px] w-full text-left text-sm">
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
                          <td class="px-3 py-3">
                            <p class="font-medium text-gray-800">{{ supply.supplyLabel }}</p>
                            <p class="mt-0.5 text-xs text-gray-500">{{ supply.equipmentName }}</p>
                            <p v-if="supply.dimensions" class="mt-0.5 text-xs text-gray-500">尺寸：{{ supply.dimensions }}</p>
                          </td>
                          <td class="px-3 py-3 text-gray-700">{{ displayPowerSupplyValue(supply.voltage) }}</td>
                          <td class="px-3 py-3 text-gray-700">{{ displayPowerSupplyValue(supply.specification) }}</td>
                          <td class="px-3 py-3 font-medium text-gray-800">{{ displayPowerSupplyValue(supply.maxAvailablePower) }}</td>
                          <td class="px-3 py-3 text-gray-700">{{ displayPowerSupplyValue(supply.connector) }}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div class="rounded-lg border border-teal-200 bg-teal-50/40 p-4">
                    <div class="mb-4">
                      <h4 class="text-sm font-semibold text-gray-800">各時段預估用電量</h4>
                      <p class="mt-1 text-xs text-gray-500">請依進場、活動及撤場時段填寫預估使用的安培數。</p>
                    </div>

                    <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
                      <div
                        v-for="({ estimate, index }) in getVenuePowerEstimates(venue.venueId)"
                        :key="estimate.key"
                        class="rounded-lg border border-gray-200 bg-white p-4"
                      >
                        <div class="mb-3">
                          <p class="text-sm font-semibold text-gray-800">{{ estimate.periodLabel }}</p>
                          <p class="text-xs text-gray-500">{{ formatDateRange(estimate.startDate, estimate.endDate) || '尚未設定日期' }}</p>
                        </div>
                        <FormField label="預估用電量 (A)" :name="`powerEstimates[${index}].estimatedPowerAmps`" required>
                          <input
                            :value="estimate.estimatedPowerAmps ?? ''"
                            type="number"
                            min="0"
                            step="0.1"
                            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                            placeholder="請填寫安培數"
                            @input="updatePowerEstimateAmps(index, $event)"
                          />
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

        <FormSection title="24 小時用電" access-key="electricity.twenty-four-hour">
          <label class="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-200 p-4 hover:bg-gray-50">
            <input
              v-model="needs24Hour.value.value"
              type="checkbox"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <div>
              <p class="text-sm font-medium text-gray-700">需要 24 小時用電</p>
              <p class="text-xs text-gray-500">勾選後需完成下方確認與設備說明。</p>
            </div>
          </label>

          <ConditionalField :visible="needs24Hour.value.value === true">
            <div class="mt-4 space-y-4">
              <label class="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <input
                  v-model="has24HourBreaker.value.value"
                  type="checkbox"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-amber-800">
                  已確認 24 小時用電設備設有獨立斷路器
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
          <label class="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-200 p-4 hover:bg-gray-50">
            <input
              v-model="needsOutdoorPower.value.value"
              type="checkbox"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <div>
              <p class="text-sm font-medium text-gray-700">需要戶外用電</p>
              <p class="text-xs text-gray-500">勾選後需完成下方確認與設備說明。</p>
            </div>
          </label>

          <ConditionalField :visible="needsOutdoorPower.value.value === true">
            <div class="mt-4 space-y-4">
              <label class="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <input
                  v-model="hasOutdoorBreakerAndRCD.value.value"
                  type="checkbox"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-amber-800">
                  已確認戶外用電設有斷路器與漏電斷路器 (RCD)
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

        <FormSection title="用電用途" access-key="electricity.purposes">
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label
              v-for="item in purposeItems"
              :key="item.label"
              class="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-3 py-2.5 transition-colors hover:bg-gray-50"
              :class="{ 'border-teal-500 bg-teal-50': item.field.value.value }"
            >
              <input
                v-model="item.field.value.value"
                type="checkbox"
                class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">{{ item.label }}</span>
            </label>
          </div>

          <FormField label="其他用途" name="purposes.other">
            <input
              v-model="purposeOther.value.value"
              type="text"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="如有其他用途可填寫"
            />
          </FormField>
        </FormSection>

        <FormSection title="少量電氣設備" access-key="electricity.small-equipment">
          <label class="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-200 p-4 hover:bg-gray-50">
            <input
              v-model="smallEquipmentOnly.value.value"
              type="checkbox"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <div>
              <p class="text-sm font-medium text-gray-700">有少量電氣設備</p>
              <p class="text-xs text-gray-500">勾選後下方設備表格皆為必填。</p>
            </div>
          </label>

          <ConditionalField :visible="smallEquipmentOnly.value.value === true">
            <div class="mt-4 space-y-4">
              <div class="overflow-x-auto">
                <table class="w-full text-sm">
                  <thead>
                    <tr class="border-b border-gray-200 text-left text-gray-600">
                      <th class="min-w-40 pb-2 pr-2 font-medium">設備名稱 <span class="text-error">*</span></th>
                      <th class="w-24 pb-2 pr-2 font-medium">數量 <span class="text-error">*</span></th>
                      <th class="min-w-36 pb-2 pr-2 font-medium">電力規格 <span class="text-error">*</span></th>
                      <th class="min-w-32 pb-2 pr-2 font-medium">尺寸 <span class="text-error">*</span></th>
                      <th class="min-w-32 pb-2 pr-2 font-medium">備註</th>
                      <th class="w-10 pb-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="(field, index) in equipmentFields"
                      :key="field.key"
                      class="border-b border-gray-100"
                    >
                      <td class="py-2 pr-2">
                        <input
                          v-model="field.value.name"
                          type="text"
                          class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                        />
                      </td>
                      <td class="py-2 pr-2">
                        <input
                          v-model.number="field.value.quantity"
                          type="number"
                          min="1"
                          class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                        />
                      </td>
                      <td class="py-2 pr-2">
                        <input
                          v-model="field.value.powerSpec"
                          type="text"
                          class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                          placeholder="例：110V/500W"
                        />
                      </td>
                      <td class="py-2 pr-2">
                        <input
                          v-model="field.value.dimensions"
                          type="text"
                          class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                          placeholder="長寬高"
                        />
                      </td>
                      <td class="py-2 pr-2">
                        <input
                          v-model="field.value.notes"
                          type="text"
                          class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                        />
                      </td>
                      <td class="py-2">
                        <button
                          type="button"
                          class="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-500"
                          @click="removeEquipmentRow(index)"
                        >
                          <LucideTrash2 class="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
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

        <FormSection title="用電規則確認" access-key="electricity.rules">
          <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-4 hover:bg-gray-50">
            <input
              v-model="cableFixedToWall.value.value"
              type="checkbox"
              class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <div class="space-y-1 text-sm text-gray-700">
              <p class="font-medium">
                我已確認用電線路與設備將依園區規則固定與配置
                <span class="text-error">*</span>
              </p>
              <p class="text-gray-500">
                電線不得任意跨越動線或阻礙通行，需妥善固定並避免造成公共安全風險。
              </p>
            </div>
          </label>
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
