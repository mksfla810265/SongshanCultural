<script setup lang="ts">
import { ACTIVITY_SEARCH_ROLES, OPERATIONS_ACTIVITY_SEARCH_API } from '~~/shared/constants/activity-search'
import { buildDeviceEstimates } from '~~/shared/utils/power-estimates'
import { getVenueById, normalizeVenueId } from '~~/shared/constants/venues'
import {
  calculateSmallEquipmentAmps,
  calculateSmallEquipmentTotalAmps,
  formatAmps,
  resolveSmallEquipmentPower,
} from '~~/shared/utils/electricity-equipment'
import { apiErrorMessage, handleCaseClosureLockedError } from '~/utils/apiError'

definePageMeta({ layout: 'admin' })

interface ActivityAttachment {
  id: string
  fileId?: string
  name: string
  missing?: boolean
}

interface ActivityDetail {
  activityName?: string | null
  organizationName?: string | null
  venueName?: string | null
  venueIds?: string[] | null
  attachments?: ActivityAttachment[]
}

interface ApplicantPowerEstimate {
  sourceKey?: string | null
  key?: string | null
  venueId?: string | null
  venueName?: string | null
  breakerAmps?: number | null
  phaseR?: number | null
  phaseS?: number | null
  phaseT?: number | null
}

interface ApplicantSmallEquipment {
  name?: string | null
  quantity?: number | null
  wattage?: number | null
  voltage?: number | null
  powerSpec?: string | null
  notes?: string | null
}

interface ApplicantElectricity {
  needsElectricity?: boolean | null
  electricianName?: string | null
  electricianPhone?: string | null
  electricianLicenseFileId?: string | null
  estimatedPowerAmps?: number | null
  maxBreakerSpec?: string | null
  phaseR?: number | null
  phaseS?: number | null
  phaseT?: number | null
  powerEstimates?: ApplicantPowerEstimate[] | null
  needs24Hour?: boolean | null
  has24HourBreaker?: boolean | null
  equipment24Hour?: string | null
  needsOutdoorPower?: boolean | null
  hasOutdoorBreakerAndRCD?: boolean | null
  outdoorEquipment?: string | null
  smallEquipmentOnly?: boolean | null
  smallEquipmentList?: ApplicantSmallEquipment[] | null
}

interface PowerEstimateGroup {
  key: string
  sourceKey: string | null
  label: string
  venueId: string
  venueName: string
  estimate: ApplicantPowerEstimate | null
}

interface PowerEstimateUpdatePayload {
  venueId: string
  sourceKey: string
  breakerAmps: number | null
  phaseR: number | null
  phaseS: number | null
  phaseT: number | null
}

interface PowerEstimateUpdateResponse extends PowerEstimateUpdatePayload {
  maxAvailableAmps: number
}

type PowerEstimateField = Exclude<keyof PowerEstimateUpdatePayload, 'venueId' | 'sourceKey'>
type PowerEstimateInputValue = string | number

interface VenuePowerSupply {
  sourceKey: string
  connector?: string | null
  maxAvailablePower?: string | null
}

interface VenuePowerSupplyGroup {
  venueId: string
  supplies?: VenuePowerSupply[]
}

interface VenuePowerSupplyResponse {
  venues?: VenuePowerSupplyGroup[]
}

interface PowerRecord {
  id: string
  mode: 'connect' | 'disconnect' | 'shared'
  electricianSignature?: string | null
  facilitySignature?: string | null
  applicantSignature?: string | null
  managementSignature?: string | null
  timestamp?: string | null
}

type PowerSignatureMode = 'connect' | 'disconnect' | 'shared'
type PowerSignatureKey = 'electricianSignature' | 'facilitySignature' | 'applicantSignature' | 'managementSignature'

const route = useRoute()
const basePath = useActivitySearchBasePath()
const activityId = computed(() => route.params.activityId as string)
const applicantDataMissingText = '未填寫'
const notificationStore = useNotificationStore()
const authStore = useAuthStore()
const readOnly = useActivitySearchReadOnly()
const operationsSearch = useOperationsActivitySearch()
const canEditPowerEstimate = computed(() => !readOnly.value && authStore.roles.some(role => ACTIVITY_SEARCH_ROLES.includes(role)))

const { data: activity, status: activityStatus, error: activityError } = useFetch<ActivityDetail>(
  computed(() => operationsSearch.value
    ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${activityId.value}`
    : `/api/admin/venue-ops/activities/${activityId.value}`),
)
const {
  data: electricity,
  status: electricityStatus,
  error: electricityError,
  refresh: refreshElectricity,
} = useFetch<ApplicantElectricity | null>(
  computed(() => operationsSearch.value
    ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${activityId.value}/application-sections/electricity`
    : `/api/applications/${activityId.value}/electricity`),
)
const {
  data: powerSupplyData,
  status: powerSupplyStatus,
  error: powerSupplyError,
} = useFetch<VenuePowerSupplyResponse>(
  computed(() => operationsSearch.value
    ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${activityId.value}/venue-power-supplies`
    : `/api/applications/${activityId.value}/venue-power-supplies`),
)
const {
  data: powerRecords,
  status: powerStatus,
  error: powerError,
  refresh: refreshPowerRecords,
} = useFetch<PowerRecord[]>(
  computed(() => operationsSearch.value
    ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${activityId.value}/sections/power`
    : `/api/admin/venue-ops/${activityId.value}/power`),
  { default: () => [] },
)

const electricianSignature = ref('')
const facilitySignature = ref('')
const applicantSignature = ref('')
const managementSignature = ref('')
const disconnectElectricianSignature = ref('')
const disconnectFacilitySignature = ref('')
const savingSignatureKey = ref<string | null>(null)
const editingPowerEstimateGroup = ref<PowerEstimateGroup | null>(null)
const powerEstimateForm = reactive<Record<PowerEstimateField, PowerEstimateInputValue>>({
  breakerAmps: '',
  phaseR: '',
  phaseS: '',
  phaseT: '',
})
const powerEstimateFormError = ref('')
const savingPowerEstimate = ref(false)
const breakerInputRef = ref<HTMLInputElement | null>(null)
const activeTab = ref<'connect' | 'disconnect' | 'shared'>('connect')
let powerEstimateModalTrigger: HTMLElement | null = null
let originalBodyOverflow = ''

const phaseInputDefinitions: Array<{ key: Exclude<PowerEstimateField, 'breakerAmps'>, label: string }> = [
  { key: 'phaseR', label: 'R相預估用電量' },
  { key: 'phaseS', label: 'S相預估用電量' },
  { key: 'phaseT', label: 'T相預估用電量' },
]
const powerEstimateFieldLabels: Record<PowerEstimateField, string> = {
  breakerAmps: '預計配置無熔絲開關規格',
  phaseR: 'R相預估用電量',
  phaseS: 'S相預估用電量',
  phaseT: 'T相預估用電量',
}

const connectRecord = computed(() => powerRecords.value.find(record => record.mode === 'connect'))
const disconnectRecord = computed(() => powerRecords.value.find(record => record.mode === 'disconnect'))
const sharedRecord = computed(() => powerRecords.value.find(record => record.mode === 'shared'))
const isPowerEstimateModalOpen = computed(() => editingPowerEstimateGroup.value !== null)

watch(connectRecord, (record) => {
  if (!record) return
  electricianSignature.value = record.electricianSignature ?? ''
  facilitySignature.value = record.facilitySignature ?? ''
}, { immediate: true })

watch(sharedRecord, (record) => {
  applicantSignature.value = record?.applicantSignature ?? ''
  managementSignature.value = record?.managementSignature ?? ''
}, { immediate: true })

watch(disconnectRecord, (record) => {
  if (!record) return
  disconnectElectricianSignature.value = record.electricianSignature ?? ''
  disconnectFacilitySignature.value = record.facilitySignature ?? ''
}, { immediate: true })

function hasValue(value: unknown) {
  return value !== undefined
    && value !== null
    && (typeof value !== 'string' || value.trim() !== '')
}

function displayValue(value: unknown, suffix = '') {
  if (!hasValue(value)) return applicantDataMissingText
  return `${String(value).trim()}${suffix}`
}

function attachmentDownloadUrl(fileId: string) {
  return `/api/files/${encodeURIComponent(fileId)}/download`
}

function parseAvailableAmps(value: string | null | undefined) {
  const match = value?.replaceAll(',', '').match(/(\d+(?:\.\d+)?)\s*A/i)
  if (!match) return undefined

  const amps = Number(match[1])
  return Number.isFinite(amps) ? amps : undefined
}

function maxAvailableAmpsForDevice(venueId: string, sourceKey: string | null) {
  const venue = powerSupplyData.value?.venues?.find(v => normalizeVenueId(v.venueId) === normalizeVenueId(venueId))
  return parseAvailableAmps(venue?.supplies?.find(s => s.sourceKey === sourceKey)?.maxAvailablePower)
}

const powerEstimates = computed(() =>
  Array.isArray(electricity.value?.powerEstimates)
    ? electricity.value.powerEstimates
    : [],
)

const smallEquipment = computed(() =>
  Array.isArray(electricity.value?.smallEquipmentList)
    ? electricity.value.smallEquipmentList
    : [],
)

const smallEquipmentTotalAmps = computed(() =>
  calculateSmallEquipmentTotalAmps(smallEquipment.value),
)

function displayEquipmentAmps(equipment: ApplicantSmallEquipment) {
  const amps = calculateSmallEquipmentAmps(equipment)
  return amps === null ? applicantDataMissingText : `${formatAmps(amps)} A`
}

function displayEquipmentPower(equipment: ApplicantSmallEquipment, field: 'wattage' | 'voltage') {
  const power = resolveSmallEquipmentPower(equipment)
  return displayValue(power[field], field === 'wattage' ? ' W' : ' V')
}

const requestedVenueIds = computed(() =>
  [...new Set(
    (activity.value?.venueIds ?? [])
      .map(venueId => normalizeVenueId(venueId))
      .filter(Boolean),
  )],
)

const activityVenueText = computed(() => {
  const names = requestedVenueIds.value.map(venueId => getVenueById(venueId)?.name || venueId)
  return names.length ? names.join('、') : activity.value?.venueName || ''
})

const hasApplicantElectricityData = computed(() => {
  const data = electricity.value
  if (!data) return false

  return data.needsElectricity === true
    || data.needs24Hour === true
    || data.has24HourBreaker === true
    || data.needsOutdoorPower === true
    || data.hasOutdoorBreakerAndRCD === true
    || data.smallEquipmentOnly === true
    || powerEstimates.value.length > 0
    || smallEquipment.value.length > 0
    || [
      data.electricianName,
      data.electricianPhone,
      data.electricianLicenseFileId,
      data.estimatedPowerAmps,
      data.maxBreakerSpec,
      data.phaseR,
      data.phaseS,
      data.phaseT,
      data.equipment24Hour,
      data.outdoorEquipment,
    ].some(hasValue)
})

const powerEstimateGroups = computed<PowerEstimateGroup[]>(() =>
  buildDeviceEstimates((powerSupplyData.value?.venues ?? []).map(group => ({
    ...group, venueName: getVenueById(group.venueId)?.name || group.venueId,
  })), powerEstimates.value).map(estimate => ({
    key: estimate.key, sourceKey: estimate.sourceKey, label: estimate.label,
    venueId: estimate.venueId, venueName: estimate.venueName, estimate,
  })),
)

const hasLegacyPowerEstimate = computed(() => {
  const data = electricity.value
  if (!data) return false

  return [
    data.estimatedPowerAmps,
    data.maxBreakerSpec,
    data.phaseR,
    data.phaseS,
    data.phaseT,
  ].some(hasValue)
})

const connectSignaturesComplete = computed(() => Boolean(
  connectRecord.value?.electricianSignature
  && connectRecord.value?.facilitySignature,
))
const disconnectSignaturesComplete = computed(() => Boolean(
  disconnectRecord.value?.electricianSignature
  && disconnectRecord.value?.facilitySignature,
))
const sharedSignaturesComplete = computed(() => Boolean(
  sharedRecord.value?.applicantSignature
  && sharedRecord.value?.managementSignature,
))
const allSignaturesComplete = computed(() => Boolean(
  connectSignaturesComplete.value
  && disconnectSignaturesComplete.value
  && sharedSignaturesComplete.value,
))
const completedSignatureCount = computed(() => [
  connectRecord.value?.electricianSignature,
  connectRecord.value?.facilitySignature,
  disconnectRecord.value?.electricianSignature,
  disconnectRecord.value?.facilitySignature,
  sharedRecord.value?.applicantSignature,
  sharedRecord.value?.managementSignature,
].filter(Boolean).length)

const electricianLicenseAttachment = computed(() => {
  const fileId = electricity.value?.electricianLicenseFileId
  if (!fileId) return null

  return activity.value?.attachments?.find(attachment =>
    attachment.id === fileId || attachment.fileId === fileId,
  ) ?? null
})

const isLoading = computed(() =>
  activityStatus.value === 'pending'
  || electricityStatus.value === 'pending'
  || powerStatus.value === 'pending',
)
const loadError = computed(() =>
  activityError.value
  || electricityError.value
  || powerError.value,
)

function canOpenPowerEstimateModal(group: PowerEstimateGroup) {
  return Boolean(
    canEditPowerEstimate.value
    && group.estimate
    && powerSupplyStatus.value !== 'pending'
    && !powerSupplyError.value
    && maxAvailableAmpsForDevice(group.venueId, group.sourceKey) !== undefined,
  )
}

function editableNumber(value: number | null | undefined) {
  return hasValue(value) ? String(value) : ''
}

function powerEstimateInputText(value: PowerEstimateInputValue) {
  // Vue 會自動把 type="number" 的 v-model 改成 number；空值則仍可能是字串。
  return String(value).trim()
}

function openPowerEstimateModal(group: PowerEstimateGroup, event: MouseEvent) {
  if (!canOpenPowerEstimateModal(group) || !group.estimate) return

  powerEstimateModalTrigger = event.currentTarget instanceof HTMLElement
    ? event.currentTarget
    : null
  powerEstimateForm.breakerAmps = editableNumber(group.estimate.breakerAmps)
  powerEstimateForm.phaseR = editableNumber(group.estimate.phaseR)
  powerEstimateForm.phaseS = editableNumber(group.estimate.phaseS)
  powerEstimateForm.phaseT = editableNumber(group.estimate.phaseT)
  powerEstimateFormError.value = ''
  editingPowerEstimateGroup.value = group

  nextTick(() => breakerInputRef.value?.focus())
}

function closePowerEstimateModal() {
  if (savingPowerEstimate.value) return

  editingPowerEstimateGroup.value = null
  powerEstimateFormError.value = ''
  const trigger = powerEstimateModalTrigger
  powerEstimateModalTrigger = null
  nextTick(() => trigger?.focus())
}

function clearOverLimitBreaker(group: PowerEstimateGroup, maxAvailableAmps: number) {
  powerEstimateForm.breakerAmps = ''
  powerEstimateFormError.value = `預計配置無熔絲開關規格不可超過 ${maxAvailableAmps} A。`
  notificationStore.add(
    'warning',
    '超過場地最大可用電力',
    `${group.venueName}的無熔絲開關規格不可超過 ${maxAvailableAmps} A，已清除輸入值。`,
    7000,
  )
  nextTick(() => breakerInputRef.value?.focus())
}

function validatePowerEstimateBreaker() {
  const group = editingPowerEstimateGroup.value
  const rawValue = powerEstimateInputText(powerEstimateForm.breakerAmps)
  if (!group || !rawValue) return

  const breakerAmps = Number(rawValue)
  const maxAvailableAmps = maxAvailableAmpsForDevice(group.venueId, group.sourceKey)
  if (!Number.isFinite(breakerAmps) || breakerAmps < 0 || maxAvailableAmps === undefined) return
  if (breakerAmps <= maxAvailableAmps) return

  clearOverLimitBreaker(group, maxAvailableAmps)
}

function buildPowerEstimatePayload(): PowerEstimateUpdatePayload | undefined {
  const group = editingPowerEstimateGroup.value
  if (!group) return undefined

  const values = {} as Record<PowerEstimateField, number | null>
  for (const field of Object.keys(powerEstimateFieldLabels) as PowerEstimateField[]) {
    const rawValue = powerEstimateInputText(powerEstimateForm[field])
    if (!rawValue) { values[field] = null; continue }
    const value = Number(rawValue)
    if ( !Number.isFinite(value) || value < 0) {
      powerEstimateFormError.value = `${powerEstimateFieldLabels[field]}必須填寫大於或等於 0 的安培數。`
      return undefined
    }
    values[field] = value
  }

  const maxAvailableAmps = maxAvailableAmpsForDevice(group.venueId, group.sourceKey)
  if (maxAvailableAmps === undefined) {
    powerEstimateFormError.value = '目前無法取得場地最大可用電力，請稍後再試。'
    return undefined
  }
  if (values.breakerAmps !== null && values.breakerAmps > maxAvailableAmps) {
    clearOverLimitBreaker(group, maxAvailableAmps)
    return undefined
  }

  return {
    venueId: group.venueId,
    sourceKey: group.sourceKey!,
    ...values,
  }
}

function powerEstimateApiErrorMessage(error: any) {
  const validationErrors = error?.response?._data?.data?.errors
    ?? error?.response?._data?.errors
    ?? error?.data?.data?.errors
    ?? error?.data?.errors

  if (validationErrors && typeof validationErrors === 'object') {
    for (const messages of Object.values(validationErrors)) {
      if (Array.isArray(messages) && typeof messages[0] === 'string') return messages[0]
      if (typeof messages === 'string') return messages
    }
  }

  return apiErrorMessage(error) ?? '目前無法儲存，請稍後再試。'
}

async function savePowerEstimate() {
  const group = editingPowerEstimateGroup.value
  if (
    !canEditPowerEstimate.value
    || !group?.estimate
    || savingPowerEstimate.value
    || powerSupplyStatus.value === 'pending'
    || powerSupplyError.value
    || maxAvailableAmpsForDevice(group.venueId, group.sourceKey) === undefined
  ) return

  powerEstimateFormError.value = ''
  try {
    const payload = buildPowerEstimatePayload()
    if (!payload) return

    savingPowerEstimate.value = true
    const savedEstimate = await $fetch<PowerEstimateUpdateResponse>(`/api/admin/venue-ops/${activityId.value}/power-estimate`, {
      method: 'POST',
      body: payload,
    })

    Object.assign(group.estimate, {
      breakerAmps: savedEstimate.breakerAmps,
      phaseR: savedEstimate.phaseR,
      phaseS: savedEstimate.phaseS,
      phaseT: savedEstimate.phaseT,
    })

    savingPowerEstimate.value = false
    closePowerEstimateModal()
    notificationStore.add('success', '預估用電量已儲存', `${group.venueName}的無熔絲開關規格與 R、S、T 相資料已更新。`)

    // 畫面已先使用儲存 API 的回傳值更新；重新讀取失敗時不應誤報成儲存失敗。
    await refreshElectricity().catch(() => undefined)
  } catch (error: any) {
    if (handleCaseClosureLockedError(error)) return

    powerEstimateFormError.value = powerEstimateApiErrorMessage(error)
  } finally {
    savingPowerEstimate.value = false
  }
}

function handlePowerEstimateModalKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isPowerEstimateModalOpen.value) {
    closePowerEstimateModal()
  }
}

watch(isPowerEstimateModalOpen, (open) => {
  if (!import.meta.client) return

  if (open) {
    originalBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = originalBodyOverflow
  }
})

onMounted(() => window.addEventListener('keydown', handlePowerEstimateModalKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handlePowerEstimateModalKeydown)
  if (import.meta.client) document.body.style.overflow = originalBodyOverflow
})

function signatureStateKey(mode: PowerSignatureMode, key: PowerSignatureKey) {
  return `${mode}:${key}`
}

function isSignatureSaved(mode: PowerSignatureMode, key: PowerSignatureKey) {
  const record = { connect: connectRecord.value, disconnect: disconnectRecord.value, shared: sharedRecord.value }[mode]
  return Boolean(record?.[key])
}

async function savePowerSignature(mode: PowerSignatureMode, key: PowerSignatureKey, signature: string) {
  const stateKey = signatureStateKey(mode, key)
  if (readOnly.value || !signature || savingSignatureKey.value || isSignatureSaved(mode, key)) return

  savingSignatureKey.value = stateKey
  try {
    await $fetch(`/api/admin/venue-ops/${activityId.value}/power-signature`, {
      method: 'POST',
      body: {
        mode,
        key,
        signature,
      },
    })
    await refreshPowerRecords()
    notificationStore.add('success', '簽名已儲存', '此筆簽名已完成儲存。')
  } catch (error: any) {
    if (handleCaseClosureLockedError(error)) return

    notificationStore.add('error', '簽名儲存失敗', error?.data?.message ?? '此筆簽名暫時無法儲存，請稍後再試。')
  } finally {
    savingSignatureKey.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <header
      class="relative overflow-hidden rounded-2xl border border-teal-100 bg-gradient-to-br from-white via-teal-50/40 to-sky-50/70 px-5 py-6 shadow-sm sm:px-7 sm:py-7"
      :aria-busy="activityStatus === 'pending'"
    >
      <div class="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-teal-200/30 blur-2xl" />
      <div class="absolute -bottom-24 left-1/3 h-52 w-52 rounded-full bg-sky-200/30 blur-3xl" />

      <div class="relative">
        <NuxtLink
          :to="`${basePath}/${activityId}`"
          class="mb-8 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-teal-700"
        >
          <LucideArrowLeft class="h-4 w-4" />
          返回活動詳情
        </NuxtLink>

        <div class="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div class="mb-3 inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white/80 px-3 py-1 text-xs font-semibold text-teal-700">
              <LucideZap class="h-3.5 w-3.5" />
              用電資料總覽
            </div>
            <h1 class="min-h-9 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              <span
                v-if="activityStatus === 'pending'"
                aria-hidden="true"
                class="block h-8 w-72 max-w-full rounded-lg bg-slate-200/80"
              />
              <span v-else>{{ activity?.activityName || '' }}</span>
            </h1>
            <p class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
              <span
                v-if="activityStatus === 'pending'"
                aria-hidden="true"
                class="h-4 w-36 rounded bg-slate-200/80"
              />
              <template v-else>
                <span>{{ activity?.organizationName || '' }}</span>
                <span v-if="activity?.organizationName" class="text-slate-600">•</span>
              </template>
              <span
                v-if="activityStatus === 'pending'"
                aria-hidden="true"
                class="h-4 w-24 rounded bg-slate-200/80"
              />
              <span v-else>活動編碼 #{{ activityId }}</span>
            </p>
          </div>

          <div class="flex w-full items-center gap-3 rounded-xl border border-teal-100 bg-white/80 px-4 py-3 shadow-sm backdrop-blur-sm sm:w-64">
            <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-100">
              <LucideBuilding2 class="h-5 w-5 text-teal-700" />
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-xs text-slate-400">使用場地</p>
              <div
                v-if="activityStatus === 'pending'"
                aria-hidden="true"
                class="mt-1 h-4 w-28 rounded bg-slate-200/80"
              />
              <p v-else class="mt-0.5 min-h-5 text-sm font-semibold text-slate-800">
                {{ activityVenueText }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>

    <section v-if="isLoading" class="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <div class="flex flex-col items-center justify-center py-12 text-center">
        <div class="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50">
          <LucideLoader2 class="h-6 w-6 animate-spin text-teal-700" />
        </div>
        <p class="mt-4 text-sm font-medium text-slate-700">正在載入活動單位用電資料</p>
      </div>
    </section>

    <section v-else-if="loadError" class="rounded-2xl border border-red-200 bg-red-50 p-6">
      <div class="flex items-start gap-3">
        <LucideCircleAlert class="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div>
          <h2 class="font-semibold text-red-900">資料載入失敗</h2>
          <p class="mt-1 text-sm text-red-700">目前無法取得活動單位用電資料，請稍後重新整理頁面。</p>
        </div>
      </div>
    </section>

    <section
      v-else-if="!electricity || !hasApplicantElectricityData"
      class="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm"
    >
      <div class="flex flex-col items-center px-6 py-16 text-center">
        <div class="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 ring-8 ring-amber-50/50">
          <LucideFileQuestion class="h-8 w-8 text-amber-600" />
        </div>
        <h2 class="mt-6 text-xl font-bold text-slate-900">{{ applicantDataMissingText }}</h2>
        <p class="mt-2 max-w-md text-sm leading-6 text-slate-500">
          此活動尚無可供場務確認的用電申請內容，待活動單位完成填寫後會顯示於此頁。
        </p>
      </div>
    </section>

    <template v-else>
      <section class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-slate-500">用電需求</span>
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50">
              <LucideZap class="h-4 w-4 text-teal-700" />
            </span>
          </div>
          <p class="mt-3 text-lg font-bold text-slate-900">
            {{ electricity.needsElectricity ? '需要用電' : '未提出需求' }}
          </p>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-slate-500">場地相別規格</span>
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50">
              <LucideGauge class="h-4 w-4 text-sky-700" />
            </span>
          </div>
          <p class="mt-3 text-lg font-bold text-slate-900">{{ powerEstimateGroups.length }} 個場地</p>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-slate-500">24 小時用電</span>
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50">
              <LucideClock3 class="h-4 w-4 text-violet-700" />
            </span>
          </div>
          <p class="mt-3 text-lg font-bold text-slate-900">
            {{ electricity.needs24Hour === true ? '有需求' : electricity.needs24Hour === false ? '無需求' : applicantDataMissingText }}
          </p>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-slate-500">戶外用電</span>
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50">
              <LucideCloudSun class="h-4 w-4 text-amber-700" />
            </span>
          </div>
          <p class="mt-3 text-lg font-bold text-slate-900">
            {{ electricity.needsOutdoorPower === true ? '有需求' : electricity.needsOutdoorPower === false ? '無需求' : applicantDataMissingText }}
          </p>
        </div>
      </section>

      <div class="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div class="space-y-6">
          <section class="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div class="flex items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50">
                <LucideUserRoundCog class="h-5 w-5 text-teal-700" />
              </span>
              <div>
                <h2 class="font-bold text-slate-900">電氣技師資料</h2>
                <p class="mt-0.5 text-xs text-slate-500">活動單位提供的專業人員與證明文件</p>
              </div>
            </div>

            <div class="grid gap-5 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
              <div>
                <p class="text-xs font-medium text-slate-400">技師姓名</p>
                <p class="mt-2 text-sm font-semibold text-slate-900">
                  {{ displayValue(electricity.electricianName) }}
                </p>
              </div>
              <div>
                <p class="text-xs font-medium text-slate-400">聯絡電話</p>
                <p class="mt-2 text-sm font-semibold text-slate-900">
                  {{ displayValue(electricity.electricianPhone) }}
                </p>
              </div>
              <div>
                <p class="text-xs font-medium text-slate-400">證明文件</p>
                <a
                  v-if="electricity.electricianLicenseFileId && electricianLicenseAttachment && !electricianLicenseAttachment.missing"
                  :href="attachmentDownloadUrl(electricity.electricianLicenseFileId)"
                  class="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 transition-colors hover:text-teal-900"
                >
                  <LucideFileDown class="h-4 w-4" />
                  {{ electricianLicenseAttachment?.name || '下載證明文件' }}
                </a>
                <p v-else-if="electricianLicenseAttachment?.missing" class="mt-2 text-sm font-semibold text-amber-700">
                  附件已於結案後清除
                </p>
                <p v-else class="mt-2 text-sm font-semibold text-amber-700">
                  {{ applicantDataMissingText }}
                </p>
              </div>
            </div>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div class="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div class="flex items-center gap-3">
                <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50">
                  <LucideGauge class="h-5 w-5 text-sky-700" />
                </span>
                <div>
                  <h2 class="font-bold text-slate-900">預估用電量與無熔絲開關規格</h2>
                  <p class="mt-0.5 text-xs text-slate-500">
                    {{ canEditPowerEstimate ? '點選場地的編輯按鈕，可一次修改無熔絲開關規格與 R、S、T 相資料' : '無熔絲開關規格與 R、S、T 相資料皆為唯讀' }}
                  </p>
                </div>
              </div>
              <span class="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                {{ powerEstimateGroups.length }} 個場地
              </span>
            </div>

            <div class="space-y-5 p-5 sm:p-6">
              <div
                v-if="canEditPowerEstimate && powerSupplyError"
                class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                <LucideCircleAlert class="mt-0.5 h-4 w-4 shrink-0" />
                場地電力上限載入失敗，暫時無法編輯預估用電量；其他接拆電功能仍可使用。
              </div>
              <article
                v-for="group in powerEstimateGroups"
                :key="group.key"
                class="overflow-hidden rounded-xl border border-slate-200"
              >
                <div class="flex items-center justify-between gap-3 bg-slate-50 px-4 py-3">
                  <div class="flex min-w-0 items-center gap-2">
                    <LucideMapPin class="h-4 w-4 shrink-0 text-teal-700" />
                    <h3 class="truncate text-sm font-bold text-slate-900">{{ group.venueName }}｜{{ group.label }}</h3>
                  </div>
                  <button
                    v-if="canEditPowerEstimate && group.estimate"
                    type="button"
                    class="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                    :disabled="!canOpenPowerEstimateModal(group)"
                    :title="powerSupplyStatus === 'pending' ? '正在載入場地電力上限' : maxAvailableAmpsForDevice(group.venueId, group.sourceKey) === undefined ? '此場地沒有可供檢核的最大可用電力資料' : '編輯預估用電量'"
                    @click="openPowerEstimateModal(group, $event)"
                  >
                    <LucideLoader2 v-if="powerSupplyStatus === 'pending'" class="h-3.5 w-3.5 animate-spin" />
                    <LucidePencil v-else class="h-3.5 w-3.5" />
                    編輯
                  </button>
                </div>

                <div v-if="group.estimate" class="bg-white p-4">
                  <dl class="mb-4">
                    <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <dt class="text-xs font-semibold text-slate-600">預計配置無熔絲開關規格</dt>
                      <dd class="mt-2 text-xl font-bold text-slate-800">{{ displayValue(group.estimate.breakerAmps, ' A') }}</dd>
                    </div>
                  </dl>
                  <dl class="grid gap-3 sm:grid-cols-3">
                    <div class="rounded-xl border border-teal-100 bg-teal-50/60 p-4">
                      <dt class="text-xs font-semibold text-slate-600">R相預估用電量</dt>
                      <dd class="mt-2 text-xl font-bold text-teal-700">{{ displayValue(group.estimate.phaseR, ' A') }}</dd>
                    </div>
                    <div class="rounded-xl border border-sky-100 bg-sky-50/60 p-4">
                      <dt class="text-xs font-semibold text-slate-600">S相預估用電量</dt>
                      <dd class="mt-2 text-xl font-bold text-sky-700">{{ displayValue(group.estimate.phaseS, ' A') }}</dd>
                    </div>
                    <div class="rounded-xl border border-amber-100 bg-amber-50/60 p-4">
                      <dt class="text-xs font-semibold text-slate-600">T相預估用電量</dt>
                      <dd class="mt-2 text-xl font-bold text-amber-700">{{ displayValue(group.estimate.phaseT, ' A') }}</dd>
                    </div>
                  </dl>
                  <p
                    v-if="canEditPowerEstimate && powerSupplyStatus !== 'pending' && !powerSupplyError && maxAvailableAmpsForDevice(group.venueId, group.sourceKey) === undefined"
                    class="mt-3 flex items-start gap-1.5 text-xs leading-5 text-amber-700"
                  >
                    <LucideTriangleAlert class="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    此場地沒有可供檢核的最大可用電力資料，暫時無法編輯。
                  </p>
                </div>
                <div v-else class="flex items-center gap-3 border-t border-amber-100 bg-amber-50 px-4 py-4">
                  <LucideTriangleAlert class="h-5 w-5 shrink-0 text-amber-600" />
                  <div>
                    <p class="text-sm font-semibold text-amber-900">{{ applicantDataMissingText }}</p>
                    <p class="mt-0.5 text-xs text-amber-700">此場地尚未填寫無熔絲開關規格與 R相、S相、T相預估用電量。</p>
                  </div>
                </div>
              </article>

              <div
                v-if="!powerEstimateGroups.length"
                class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-5 text-center"
              >
                <LucideTriangleAlert class="mx-auto h-5 w-5 text-amber-600" />
                <p class="mt-2 text-sm font-semibold text-amber-800">{{ applicantDataMissingText }}</p>
              </div>

              <div v-if="hasLegacyPowerEstimate" class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p class="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">舊版整體配置資料</p>
                <dl class="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <dt class="text-xs text-slate-400">舊版整體安培數</dt>
                    <dd class="mt-1 font-semibold text-slate-800">{{ displayValue(electricity.estimatedPowerAmps, ' A') }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-400">舊版斷路器規格</dt>
                    <dd class="mt-1 font-semibold text-slate-800">{{ displayValue(electricity.maxBreakerSpec) }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-400">R 相</dt>
                    <dd class="mt-1 font-semibold text-slate-800">{{ displayValue(electricity.phaseR, ' A') }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-400">S 相</dt>
                    <dd class="mt-1 font-semibold text-slate-800">{{ displayValue(electricity.phaseS, ' A') }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-400">T 相</dt>
                    <dd class="mt-1 font-semibold text-slate-800">{{ displayValue(electricity.phaseT, ' A') }}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>

          <section class="grid gap-4 lg:grid-cols-2">
            <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div class="flex items-start justify-between gap-4">
                <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50">
                  <LucideClock3 class="h-5 w-5 text-violet-700" />
                </span>
                <span
                  class="rounded-full px-2.5 py-1 text-xs font-semibold"
                  :class="electricity.needs24Hour === true ? 'bg-violet-50 text-violet-700' : electricity.needs24Hour === false ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-700'"
                >
                  {{ electricity.needs24Hour === true ? '有需求' : electricity.needs24Hour === false ? '無需求' : applicantDataMissingText }}
                </span>
              </div>
              <h2 class="mt-4 font-bold text-slate-900">24 小時用電</h2>
              <template v-if="electricity.needs24Hour === true">
                <div class="mt-4 space-y-3">
                  <div class="flex items-center gap-2 text-sm">
                    <LucideCircleCheck v-if="electricity.has24HourBreaker" class="h-4 w-4 text-emerald-600" />
                    <LucideCircleX v-else class="h-4 w-4 text-amber-600" />
                    <span class="text-slate-700">
                      {{ electricity.has24HourBreaker ? '已確認設有獨立斷路器' : '獨立斷路器尚未確認' }}
                    </span>
                  </div>
                  <div class="rounded-lg bg-slate-50 p-3">
                    <p class="text-xs text-slate-400">設備說明</p>
                    <p class="mt-1 whitespace-pre-line text-sm leading-6 text-slate-700">
                      {{ displayValue(electricity.equipment24Hour) }}
                    </p>
                  </div>
                </div>
              </template>
              <p v-else-if="electricity.needs24Hour === false" class="mt-3 text-sm text-slate-500">本次活動未申請 24 小時不斷電。</p>
              <p v-else class="mt-3 text-sm text-amber-700">{{ applicantDataMissingText }}</p>
            </div>

            <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div class="flex items-start justify-between gap-4">
                <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50">
                  <LucideCloudSun class="h-5 w-5 text-amber-700" />
                </span>
                <span
                  class="rounded-full px-2.5 py-1 text-xs font-semibold"
                  :class="electricity.needsOutdoorPower === true ? 'bg-amber-50 text-amber-700' : electricity.needsOutdoorPower === false ? 'bg-slate-100 text-slate-500' : 'bg-rose-50 text-rose-700'"
                >
                  {{ electricity.needsOutdoorPower === true ? '有需求' : electricity.needsOutdoorPower === false ? '無需求' : applicantDataMissingText }}
                </span>
              </div>
              <h2 class="mt-4 font-bold text-slate-900">戶外用電</h2>
              <template v-if="electricity.needsOutdoorPower === true">
                <div class="mt-4 space-y-3">
                  <div class="flex items-center gap-2 text-sm">
                    <LucideCircleCheck v-if="electricity.hasOutdoorBreakerAndRCD" class="h-4 w-4 text-emerald-600" />
                    <LucideCircleX v-else class="h-4 w-4 text-amber-600" />
                    <span class="text-slate-700">
                      {{ electricity.hasOutdoorBreakerAndRCD ? '已確認斷路器與漏電斷路器' : '安全斷路器尚未確認' }}
                    </span>
                  </div>
                  <div class="rounded-lg bg-slate-50 p-3">
                    <p class="text-xs text-slate-400">設備與防護方式</p>
                    <p class="mt-1 whitespace-pre-line text-sm leading-6 text-slate-700">
                      {{ displayValue(electricity.outdoorEquipment) }}
                    </p>
                  </div>
                </div>
              </template>
              <p v-else-if="electricity.needsOutdoorPower === false" class="mt-3 text-sm text-slate-500">本次活動未申請戶外用電。</p>
              <p v-else class="mt-3 text-sm text-rose-700">{{ applicantDataMissingText }}</p>
            </div>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div class="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div class="flex items-center gap-3">
                <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50">
                  <LucidePlugZap class="h-5 w-5 text-orange-700" />
                </span>
                <div>
                  <h2 class="font-bold text-slate-900">自備器材規格清單</h2>
                  <p class="mt-0.5 text-xs text-slate-500">活動單位自備的器材規格</p>
                </div>
              </div>
              <p v-if="smallEquipment.length" class="shrink-0 text-sm font-medium text-slate-500">
                清單總安培數
                <span class="ml-2 text-lg font-bold text-teal-700">{{ formatAmps(smallEquipmentTotalAmps) }} A</span>
              </p>
            </div>

            <div class="p-5 sm:p-6">
              <div v-if="smallEquipment.length" class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="min-w-[860px] w-full text-left text-sm">
                  <thead class="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      <th class="px-4 py-3 font-semibold">設備名稱</th>
                      <th class="px-4 py-3 font-semibold">數量</th>
                      <th class="px-4 py-3 font-semibold">瓦數</th>
                      <th class="px-4 py-3 font-semibold">支援電壓</th>
                      <th class="px-4 py-3 font-semibold">安培數</th>
                      <th class="px-4 py-3 font-semibold">備註</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    <tr v-for="(equipment, index) in smallEquipment" :key="`${equipment.name || 'equipment'}-${index}`">
                      <td class="px-4 py-3 font-semibold text-slate-900">{{ displayValue(equipment.name) }}</td>
                      <td class="px-4 py-3 text-slate-600">{{ displayValue(equipment.quantity) }}</td>
                      <td class="px-4 py-3 text-slate-600">{{ displayEquipmentPower(equipment, 'wattage') }}</td>
                      <td class="px-4 py-3 text-slate-600">{{ displayEquipmentPower(equipment, 'voltage') }}</td>
                      <td class="px-4 py-3 font-semibold text-teal-700">{{ displayEquipmentAmps(equipment) }}</td>
                      <td class="px-4 py-3 text-slate-600">{{ displayValue(equipment.notes) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-else class="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-4">
                <LucidePackageOpen class="h-5 w-5 text-slate-400" />
                <p class="text-sm font-medium text-slate-600">
                  {{ electricity.smallEquipmentOnly === false ? '本次無自備器材' : applicantDataMissingText }}
                </p>
              </div>
            </div>
          </section>
        </div>

        <aside class="space-y-5 xl:sticky xl:top-6">
          <section class="rounded-2xl border border-teal-100 bg-teal-50/70 p-5 shadow-sm">
            <div class="flex items-center gap-2 text-teal-700">
              <LucideInfo class="h-4 w-4" />
              <p class="text-xs font-semibold uppercase tracking-wide">資料來源</p>
            </div>
            <p class="mt-3 text-sm leading-6 text-slate-600">
              資料原始內容來自活動單位提交的用電需求表；{{ canEditPowerEstimate ? '場務可依現場配置一次調整無熔絲開關規格與 R、S、T 相資料。' : '目前帳號僅能檢視本頁資料。' }}
            </p>
          </section>
        </aside>
      </div>

      <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div class="mb-6">
          <h2 class="text-lg font-bold text-slate-900">接拆電簽名檔</h2>
          <p class="mt-1 text-sm text-slate-500">{{ readOnly ? '申請單位及場務單位簽名由接電與拆電共用。' : '每一筆簽名確認後會立即儲存，申請單位及場務單位簽名由接電與拆電共用。' }}</p>
        </div>

        <div class="mb-6 grid gap-2 rounded-xl bg-slate-100 p-1.5 sm:grid-cols-3">
          <button
            type="button"
            :disabled="!!savingSignatureKey"
            class="flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors"
            :class="activeTab === 'connect' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
            @click="activeTab = 'connect'"
          >
            <LucideCircleCheck v-if="connectSignaturesComplete" class="h-4 w-4 text-emerald-600" />
            <LucideZap v-else class="h-4 w-4" />
            接電簽名
          </button>
          <button
            type="button"
            :disabled="!!savingSignatureKey"
            class="flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors"
            :class="activeTab === 'disconnect' ? 'bg-white text-orange-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
            @click="activeTab = 'disconnect'"
          >
            <LucideCircleCheck v-if="disconnectSignaturesComplete" class="h-4 w-4 text-emerald-600" />
            <LucideZapOff v-else class="h-4 w-4" />
            拆電簽名
          </button>
          <button
            type="button"
            :disabled="!!savingSignatureKey"
            class="flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors"
            :class="activeTab === 'shared' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
            @click="activeTab = 'shared'"
          >
            <LucideCircleCheck v-if="sharedSignaturesComplete" class="h-4 w-4 text-emerald-600" />
            <LucideUsers v-else class="h-4 w-4" />
            申請單位及場務單位
          </button>
        </div>

        <div v-if="activeTab === 'connect'" class="rounded-xl border border-teal-200 bg-teal-50/40 p-4 sm:p-5">
          <div class="mb-5 flex items-center gap-3">
            <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-100">
              <LucideZap class="h-4 w-4 text-teal-700" />
            </span>
            <div>
              <h3 class="font-bold text-slate-900">接電簽名檔</h3>
              <p v-if="!readOnly" class="mt-0.5 text-xs text-slate-500">請完成兩位接電檢核人簽名。</p>
            </div>
          </div>
          <div class="grid gap-6 lg:grid-cols-2">
            <SignaturePad
              v-model="electricianSignature"
              label="申請單位的接電檢核人"
              fluid
              require-confirmation
              :disabled="readOnly"
              :confirmed="isSignatureSaved('connect', 'electricianSignature')"
              :saving="savingSignatureKey === signatureStateKey('connect', 'electricianSignature')"
              @save="savePowerSignature('connect', 'electricianSignature', $event)"
            />
            <SignaturePad
              v-model="facilitySignature"
              label="園區設備承商接電檢核人"
              fluid
              require-confirmation
              :disabled="readOnly"
              :confirmed="isSignatureSaved('connect', 'facilitySignature')"
              :saving="savingSignatureKey === signatureStateKey('connect', 'facilitySignature')"
              @save="savePowerSignature('connect', 'facilitySignature', $event)"
            />
          </div>
        </div>

        <div v-else-if="activeTab === 'disconnect'" class="rounded-xl border border-orange-200 bg-orange-50/40 p-4 sm:p-5">
          <div class="mb-5 flex items-center gap-3">
            <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-100">
              <LucideZapOff class="h-4 w-4 text-orange-700" />
            </span>
            <div>
              <h3 class="font-bold text-slate-900">拆電簽名檔</h3>
              <p v-if="!readOnly" class="mt-0.5 text-xs text-slate-500">請完成兩位拆電檢核人簽名。</p>
            </div>
          </div>
          <div class="grid gap-6 lg:grid-cols-2">
            <SignaturePad
              v-model="disconnectElectricianSignature"
              label="申請單位的拆電檢核人"
              fluid
              require-confirmation
              :disabled="readOnly"
              :confirmed="isSignatureSaved('disconnect', 'electricianSignature')"
              :saving="savingSignatureKey === signatureStateKey('disconnect', 'electricianSignature')"
              @save="savePowerSignature('disconnect', 'electricianSignature', $event)"
            />
            <SignaturePad
              v-model="disconnectFacilitySignature"
              label="園區設備承商拆電檢核人"
              fluid
              require-confirmation
              :disabled="readOnly"
              :confirmed="isSignatureSaved('disconnect', 'facilitySignature')"
              :saving="savingSignatureKey === signatureStateKey('disconnect', 'facilitySignature')"
              @save="savePowerSignature('disconnect', 'facilitySignature', $event)"
            />
          </div>
        </div>

        <div v-else class="rounded-xl border border-sky-200 bg-sky-50/40 p-4 sm:p-5">
          <div class="mb-5 flex items-center gap-3">
            <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-100">
              <LucideUsers class="h-4 w-4 text-sky-700" />
            </span>
            <div>
              <h3 class="font-bold text-slate-900">申請單位及場務單位簽名檔</h3>
              <p class="mt-0.5 text-xs text-slate-500">這兩個簽名由接電與拆電紀錄共用。</p>
            </div>
          </div>
          <div class="grid gap-6 lg:grid-cols-2">
            <SignaturePad
              v-model="applicantSignature"
              label="申請單位"
              fluid
              require-confirmation
              :disabled="readOnly"
              :confirmed="isSignatureSaved('shared', 'applicantSignature')"
              :saving="savingSignatureKey === signatureStateKey('shared', 'applicantSignature')"
              @save="savePowerSignature('shared', 'applicantSignature', $event)"
            />
            <SignaturePad
              v-model="managementSignature"
              label="場務單位"
              fluid
              require-confirmation
              :disabled="readOnly"
              :confirmed="isSignatureSaved('shared', 'managementSignature')"
              :saving="savingSignatureKey === signatureStateKey('shared', 'managementSignature')"
              @save="savePowerSignature('shared', 'managementSignature', $event)"
            />
          </div>
        </div>

        <div class="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div>
            <p class="text-sm font-semibold text-slate-800">簽名進度：{{ completedSignatureCount }} / 6</p>
            <p class="mt-1 text-xs" :class="allSignaturesComplete ? 'text-emerald-700' : 'text-slate-500'">
              {{ allSignaturesComplete ? '六個簽名均已完成儲存。' : readOnly ? '尚有簽名未完成。' : '每完成一筆簽名即會立即儲存，不必等待六筆全部完成。' }}
            </p>
          </div>
        </div>
      </section>
    </template>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="canEditPowerEstimate && editingPowerEstimateGroup"
          class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="power-estimate-modal-title"
          :aria-describedby="powerEstimateFormError ? 'power-estimate-form-error' : undefined"
          @mousedown.self="closePowerEstimateModal"
        >
          <form
            class="modal-panel flex max-h-[calc(100vh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            novalidate
            @submit.prevent="savePowerEstimate"
          >
            <header class="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
              <div>
                <h2 id="power-estimate-modal-title" class="text-lg font-bold text-slate-900">編輯預估用電量</h2>
                <p class="mt-1 text-sm text-slate-500">{{ editingPowerEstimateGroup.venueName }}｜{{ editingPowerEstimateGroup.label }}</p>
              </div>
              <button
                type="button"
                class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="關閉編輯視窗"
                :disabled="savingPowerEstimate"
                @click="closePowerEstimateModal"
              >
                <LucideX class="h-5 w-5" />
              </button>
            </header>

            <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              <label class="block" for="power-estimate-breaker-amps">
                <span class="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-800">
                  <span>預計配置無熔絲開關規格（選填）</span>
                  <span class="text-xs font-medium text-sky-700">
                    設備上限 {{ maxAvailableAmpsForDevice(editingPowerEstimateGroup.venueId, editingPowerEstimateGroup.sourceKey) }} A
                  </span>
                </span>
                <div class="relative mt-2">
                  <input
                    id="power-estimate-breaker-amps"
                    ref="breakerInputRef"
                    v-model="powerEstimateForm.breakerAmps"
                    type="number"
                    inputmode="decimal"
                    min="0"
                    :max="maxAvailableAmpsForDevice(editingPowerEstimateGroup.venueId, editingPowerEstimateGroup.sourceKey)"
                    step="any"
                    class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-10 text-sm text-slate-900 shadow-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:bg-slate-100"
                    placeholder="請填寫無熔絲開關規格"
                    :disabled="savingPowerEstimate"
                    :aria-invalid="powerEstimateFormError ? 'true' : undefined"
                    :aria-describedby="powerEstimateFormError ? 'power-estimate-breaker-help power-estimate-form-error' : 'power-estimate-breaker-help'"
                    @blur="validatePowerEstimateBreaker"
                  >
                  <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-slate-400">A</span>
                </div>
                <span id="power-estimate-breaker-help" class="mt-1.5 block text-xs text-slate-500">填寫時不可超過此設備的最大可用電力。</span>
              </label>

              <div class="grid gap-4 sm:grid-cols-3">
                <label
                  v-for="phase in phaseInputDefinitions"
                  :key="phase.key"
                  class="block"
                  :for="`power-estimate-${phase.key}`"
                >
                  <span class="text-sm font-semibold text-slate-800">
                    {{ phase.label }}（選填）
                  </span>
                  <div class="relative mt-2">
                    <input
                      :id="`power-estimate-${phase.key}`"
                      v-model="powerEstimateForm[phase.key]"
                      type="number"
                      inputmode="decimal"
                      min="0"
                      step="any"
                        class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-10 text-sm text-slate-900 shadow-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:bg-slate-100"
                      :placeholder="phase.label"
                      :disabled="savingPowerEstimate"
                      :aria-invalid="powerEstimateFormError ? 'true' : undefined"
                      :aria-describedby="powerEstimateFormError ? 'power-estimate-form-error' : undefined"
                    >
                    <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-slate-400">A</span>
                  </div>
                </label>
              </div>

              <div
                v-if="powerEstimateFormError"
                id="power-estimate-form-error"
                class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                role="alert"
                aria-live="polite"
              >
                <LucideCircleAlert class="mt-0.5 h-4 w-4 shrink-0" />
                {{ powerEstimateFormError }}
              </div>
            </div>

            <footer class="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                class="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                :disabled="savingPowerEstimate"
                @click="closePowerEstimateModal"
              >
                取消
              </button>
              <button
                type="submit"
                class="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                :disabled="savingPowerEstimate"
              >
                <LucideLoader2 v-if="savingPowerEstimate" class="h-4 w-4 animate-spin" />
                <LucideSave v-else class="h-4 w-4" />
                {{ savingPowerEstimate ? '儲存中' : '儲存修改' }}
              </button>
            </footer>
          </form>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
