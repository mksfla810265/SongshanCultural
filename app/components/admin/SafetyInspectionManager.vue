<script setup lang="ts">
import { toTaipeiTimestamp } from '~~/shared/utils/date'
import FormDateInput from '~/components/form/FormDateInput.vue'
import SignaturePad from '~/components/form/SignaturePad.vue'
import FileUpload, { type FileInfo } from '~/components/form/FileUpload.vue'
import { handleCaseClosureLockedError } from '~/utils/apiError'
import { OPERATIONS_ACTIVITY_SEARCH_API, type ActivitySearchPath } from '~~/shared/constants/activity-search'

type InspectionType = 'initial' | 'reinspection'
type ChecklistStatus = 'passed' | 'failed' | 'notApplicable'
type SafetySignatureKey = 'applicant' | 'venueOps'
type SafetySignatures = Record<SafetySignatureKey, string>
type ChecklistKey
  = | 'fireExtinguisher'
    | 'fireHydrantExposed'
    | 'fireHydrantAccessDoor'
    | 'flameRetardantLabels'
    | 'mainAisleWidth'
    | 'exitSigns'
    | 'machineRoomClearance'
    | 'outdoorPermeableCanvas'
    | 'pathwayWiringSecured'
    | 'outdoorInstallationStable'
    | 'other'

interface ChecklistItem {
  status: ChecklistStatus | ''
  quantity: number | null
  note: string
}

interface SafetyRecord {
  id: string
  inspectionNumber: number
  photoFileIds: string[]
  missingPhotoFileIds?: string[]
  inspectionType: InspectionType
  passed: boolean
  checklist: Partial<Record<ChecklistKey, Partial<ChecklistItem>>>
  failureReasons: ChecklistKey[]
  reinspectionTime: string | null
  otherNotes: string | null
  signatureSavedAt?: Partial<Record<keyof SafetySignatures, string | null>>
  signatures?: Partial<SafetySignatures> | null
  applicantSignature?: string | null
  timestamp: string | null
}

interface ActivitySummary {
  activityName?: string | null
  organizationName?: string | null
  basicInfo?: {
    activityName?: string | null
    organizationName?: string | null
  } | null
}

interface ChecklistDefinition {
  key: ChecklistKey
  label: string
  quantityUnit?: string
  allowNotApplicable?: boolean
}

interface InspectionForm {
  photos: FileInfo[]
  checklist: Record<ChecklistKey, ChecklistItem>
  reinspectionAt: string
  otherNotes: string
  signatureSavedAt: Partial<Record<keyof SafetySignatures, string | null>>
  signatures: SafetySignatures
}

const props = defineProps<{
  activityId: string
  basePath: '/admin/operations' | ActivitySearchPath
}>()

const checklistDefinitions: ChecklistDefinition[] = [
  { key: 'fireExtinguisher', label: '確認滅火器數量', quantityUnit: '支' },
  { key: 'fireHydrantExposed', label: '消防栓箱均完整露出，箱門可以全開' },
  { key: 'fireHydrantAccessDoor', label: '消防栓箱前設有尺寸足夠之合格活動門，並加上告示牌' },
  { key: 'flameRetardantLabels', label: '室內需要防焰的物件，均配有防焰標章', quantityUnit: '個' },
  { key: 'mainAisleWidth', label: '確認主走道寬度符合園區安全規範要求' },
  { key: 'exitSigns', label: '逃生指示燈位置均安裝正確' },
  { key: 'machineRoomClearance', label: '機房／電箱前均淨空' },
  { key: 'outdoorPermeableCanvas', label: '戶外主視覺的帆布確認是透風帆布', allowNotApplicable: true },
  { key: 'pathwayWiringSecured', label: '行經過道處的走線均已固定' },
  { key: 'outdoorInstallationStable', label: '戶外裝置是否穩固、不搖晃', allowNotApplicable: true },
  { key: 'other', label: '其他', allowNotApplicable: true },
]

function blankChecklist(): Record<ChecklistKey, ChecklistItem> {
  return Object.fromEntries(checklistDefinitions.map(item => [
    item.key,
    { status: '', quantity: null, note: '' },
  ])) as Record<ChecklistKey, ChecklistItem>
}

function blankForm(): InspectionForm {
  return {
    photos: [],
    checklist: blankChecklist(),
    reinspectionAt: '',
    otherNotes: '',
    signatureSavedAt: {},
    signatures: {
      applicant: '',
      venueOps: '',
    },
  }
}

const operationsSearch = useOperationsActivitySearch()
const activityEndpoint = computed(() => operationsSearch.value
  ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${props.activityId}`
  : `/api/admin/venue-ops/activities/${props.activityId}`)
const recordsEndpoint = computed(() => `${activityEndpoint.value}/${operationsSearch.value ? 'sections/safety' : 'safety'}`)
const recordsWriteEndpoint = computed(() => props.basePath === '/admin/operations'
  ? `/api/admin/operations/activities/${props.activityId}/safety`
  : `/api/admin/venue-ops/activities/${props.activityId}/safety`)
const activitySearchReadOnly = useActivitySearchReadOnly()
const backRoute = computed(() => `${props.basePath}/${props.activityId}`)

const { data: activity, status: activityStatus } = useFetch<ActivitySummary>(activityEndpoint)
const {
  data: records,
  error: recordsError,
  status: recordsStatus,
} = useFetch<SafetyRecord[]>(recordsEndpoint, {
  default: () => [],
  transform: normalizeRecords,
})

const forms = reactive<Record<number, InspectionForm>>({ 0: blankForm() })
const activeNumber = ref(0)
const activeInspection = computed<InspectionType>(() => activeNumber.value === 0 ? 'initial' : 'reinspection')
function inspectionLabel(number: number) {
  if (number === 0) return '初檢'
  const digits = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']
  const label = number < 10 ? digits[number] : number < 20 ? `十${digits[number % 10]}` : number < 100 ? `${digits[Math.floor(number / 10)]}十${digits[number % 10]}` : String(number)
  return `第${label}次複檢`
}
const activeLabel = computed(() => inspectionLabel(activeNumber.value))
const submitting = ref(false)
const submitError = ref('')
const submitSuccess = ref('')
const resetTarget = ref<number | null>(null)
const resetting = ref(false)
const resetError = ref('')

const initialRecord = computed(() => records.value?.find(record => record.inspectionType === 'initial') ?? null)
const reinspectionRecords = computed(() => (records.value ?? []).filter(record => record.inspectionNumber > 0).sort((a, b) => a.inspectionNumber - b.inspectionNumber))
const latestRecord = computed(() => reinspectionRecords.value.at(-1) ?? initialRecord.value)
const nextNumber = computed(() => (latestRecord.value?.inspectionNumber ?? 0) + 1)
const canReinspect = computed(() => !activitySearchReadOnly.value && Boolean(latestRecord.value?.failureReasons.length))
const previousRecord = computed(() => records.value?.find(record => record.inspectionNumber === activeNumber.value - 1) ?? null)
const activeForm = computed(() => forms[activeNumber.value]!)
const uploadingPhotos = computed(() => activeForm.value.photos.some(photo => !photo.error && !photo.id))
const activeRecord = computed(() => records.value?.find(record => record.inspectionNumber === activeNumber.value) ?? null)
const isReadOnly = computed(() => activitySearchReadOnly.value || Boolean(activeRecord.value))
const canModifyActive = computed(() => !activitySearchReadOnly.value && Boolean(activeRecord.value && activeRecord.value.id === latestRecord.value?.id))
const visibleDefinitions = computed(() => activeInspection.value === 'initial'
  ? checklistDefinitions
  : checklistDefinitions.filter(item => previousRecord.value?.failureReasons.includes(item.key)))
const activeFailedKeys = computed(() => visibleDefinitions.value
  .filter(item => activeForm.value.checklist[item.key].status === 'failed')
  .map(item => item.key))
const hasActiveFailures = computed(() => activeFailedKeys.value.length > 0)
const activityName = computed(() => activity.value?.activityName || activity.value?.basicInfo?.activityName || '')
const organizationName = computed(() => activity.value?.organizationName || activity.value?.basicInfo?.organizationName || '')
const loading = computed(() => activityStatus.value === 'pending' || recordsStatus.value === 'pending')

const checklistItemIssues = computed(() => {
  const issues: Record<ChecklistKey, string[]> = {
    fireExtinguisher: [],
    fireHydrantExposed: [],
    fireHydrantAccessDoor: [],
    flameRetardantLabels: [],
    mainAisleWidth: [],
    exitSigns: [],
    machineRoomClearance: [],
    outdoorPermeableCanvas: [],
    pathwayWiringSecured: [],
    outdoorInstallationStable: [],
    other: [],
  }
  for (const definition of visibleDefinitions.value) {
    const item = activeForm.value.checklist[definition.key]
    if (!item.status) {
      issues[definition.key].push('尚未選擇檢查結果')
      continue
    }
    if (item.status === 'notApplicable' && !definition.allowNotApplicable) {
      issues[definition.key].push('不可選擇不適用')
    }
    if (definition.quantityUnit && (
      item.quantity === null
      || !Number.isInteger(item.quantity)
      || item.quantity < 0
      || item.quantity > 9999
    )) {
      issues[definition.key].push('請填寫正確數量')
    }
    if (definition.key === 'other' && item.status === 'passed') {
      issues[definition.key].push('請選擇無或待改善')
    }
    if (definition.key === 'other' && item.status === 'failed' && !item.note.trim()) {
      issues[definition.key].push('選擇待改善時必須填寫事項')
    }
  }

  return issues
})

const missingRequirements = computed(() => {
  const missing = visibleDefinitions.value.flatMap(definition => checklistItemIssues.value[definition.key]
    .map(issue => `${definition.label}：${issue}`))

  if (hasActiveFailures.value && !activeForm.value.reinspectionAt) {
    missing.push('請設定預定複檢日期')
  }
  if (!activeForm.value.signatures.applicant) missing.push('請完成申請單位簽名')
  if (!activeForm.value.signatures.venueOps) missing.push('請完成場務簽名')
  if (activeForm.value.photos.some(photo => !photo.id || photo.error || (photo.progress !== undefined && photo.progress < 100))) missing.push('請等待照片上傳完成，或移除上傳失敗的照片')

  return missing
})
const canSubmit = computed(() => !recordsError.value && !submitting.value && !isReadOnly.value && missingRequirements.value.length === 0)

function checklistNumber(key: ChecklistKey) {
  return checklistDefinitions.findIndex(definition => definition.key === key) + 1
}

function isChecklistItemCompliant(key: ChecklistKey) {
  const status = activeForm.value.checklist[key].status
  return checklistItemIssues.value[key].length === 0
    && (status === 'passed' || status === 'notApplicable')
}

function checklistIndicatorClass(key: ChecklistKey) {
  if (isChecklistItemCompliant(key)) return 'bg-emerald-100 text-emerald-700'
  if (checklistItemIssues.value[key].length > 0) return 'bg-red-50 text-red-600 ring-1 ring-inset ring-red-200'
  if (activeForm.value.checklist[key].status === 'failed') return 'bg-amber-100 text-amber-700'
  return 'bg-gray-100 text-gray-600'
}

function normalizeRecords(value: unknown): SafetyRecord[] {
  if (!Array.isArray(value)) throw new TypeError('安全檢查 API 回傳格式錯誤')

  return value.filter(record => record && typeof record === 'object').map((record) => {
    const source = record as SafetyRecord
    return {
      ...source,
      inspectionNumber: source.inspectionNumber ?? (source.inspectionType === 'reinspection' ? 1 : 0),
      photoFileIds: source.photoFileIds ?? [],
      missingPhotoFileIds: source.missingPhotoFileIds,
      inspectionType: source.inspectionType === 'reinspection' ? 'reinspection' : 'initial',
      checklist: source.checklist && typeof source.checklist === 'object' ? source.checklist : {},
      failureReasons: Array.isArray(source.failureReasons) ? source.failureReasons : [],
    }
  })
}

function hydrateForm(number: number, record: SafetyRecord | null) {
  if (!record) return

  const form = forms[number] ?? (forms[number] = blankForm())
  form.photos = record.photoFileIds.map(id => ({
    id,
    name: '檢查照片',
    size: 0,
    missing: record.missingPhotoFileIds?.includes(id) ?? false,
  }))
  for (const definition of checklistDefinitions) {
    const saved = record.checklist[definition.key]
    form.checklist[definition.key] = {
      status: saved?.status === 'passed' || saved?.status === 'failed' || saved?.status === 'notApplicable'
        ? saved.status
        : '',
      quantity: typeof saved?.quantity === 'number' ? saved.quantity : null,
      note: typeof saved?.note === 'string' ? saved.note : '',
    }
  }
  form.reinspectionAt = record.reinspectionTime?.slice(0, 10) ?? ''
  form.otherNotes = record.otherNotes ?? ''
  form.signatureSavedAt = record.signatureSavedAt ?? {}
  form.signatures = {
    applicant: record.signatures?.applicant ?? record.applicantSignature ?? '',
    venueOps: record.signatures?.venueOps ?? '',
  }
}

watch(records, () => {
  for (const record of records.value ?? []) hydrateForm(record.inspectionNumber, record)
}, { immediate: true })

function selectInspection(number: number) {
  if (submitting.value || resetting.value || uploadingPhotos.value) return
  forms[number] ??= blankForm()
  activeNumber.value = number
  submitError.value = ''
  submitSuccess.value = ''
}

function openResetModal() {
  if (!canModifyActive.value) return
  resetTarget.value = activeNumber.value
  resetError.value = ''
}

function closeResetModal() {
  if (resetting.value) return
  resetTarget.value = null
  resetError.value = ''
}

async function confirmReset() {
  const number = resetTarget.value
  if (activitySearchReadOnly.value || number === null || resetting.value) return
  const inspectionType = number === 0 ? 'initial' : 'reinspection'

  resetting.value = true
  resetError.value = ''
  submitError.value = ''
  submitSuccess.value = ''

  try {
    await $fetch(`${recordsWriteEndpoint.value}/${inspectionType}`, {
      method: 'DELETE', query: { inspectionNumber: number, recordId: activeRecord.value?.id },
    })

    const form = forms[number]!
    form.photos = form.photos.filter(photo => !photo.missing)
    form.signatureSavedAt = {}
    form.signatures = {
      applicant: '',
      venueOps: '',
    }
    delete forms[number + 1]
    records.value = (records.value ?? []).filter(record => record.inspectionNumber !== number)

    resetTarget.value = null
    submitSuccess.value = `${inspectionLabel(number)}已開放修改，請調整內容並由雙方重新簽名後儲存。`
  }
  catch (cause) {
    resetError.value = responseMessage(cause)
  }
  finally {
    resetting.value = false
  }
}

function setStatus(key: ChecklistKey, status: ChecklistStatus) {
  if (isReadOnly.value) return
  activeForm.value.checklist[key].status = status
}

function statusButtonClass(key: ChecklistKey, status: ChecklistStatus) {
  const selected = activeForm.value.checklist[key].status === status
  if (!selected) return 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'
  if (status === 'passed') return 'border-emerald-600 bg-emerald-50 text-emerald-700'
  if (status === 'failed') return 'border-amber-600 bg-amber-50 text-amber-700'
  return 'border-gray-500 bg-gray-100 text-gray-700'
}

function inspectionResult(record: SafetyRecord | null) {
  if (!record) return '尚未儲存'
  return record.passed ? '全部符合' : `${record.failureReasons.length} 項待改善`
}

function formatDateTime(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.replace('T', ' ').slice(0, 16)
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function formatDate(value?: string | null) {
  if (!value) return '—'
  const date = value.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.replaceAll('-', '/') : value
}

function responseMessage(cause: unknown) {
  if (handleCaseClosureLockedError(cause)) return ''
  const failure = cause as any
  const response = failure?.data?.data ?? failure?.data
  const errors = response?.errors
  const firstError = errors && Object.values(errors).flat()[0]
  return String(firstError || response?.message || failure?.data?.message || failure?.message || '安全檢查儲存失敗')
}

async function submitInspection() {
  if (activitySearchReadOnly.value) return
  if (!canSubmit.value) {
    submitError.value = '尚有資料未完成，請依各項目內的提示補齊後再儲存。'
    return
  }

  submitting.value = true
  submitError.value = ''
  submitSuccess.value = ''

  try {
    const checklist = Object.fromEntries(visibleDefinitions.value.map((definition) => {
      const item = activeForm.value.checklist[definition.key]
      return [definition.key, {
        status: item.status,
        quantity: definition.quantityUnit ? item.quantity : null,
        note: item.note.trim() || null,
      }]
    }))

    const savedRecord = await $fetch<SafetyRecord>(recordsWriteEndpoint.value, {
      method: 'POST',
      body: {
        inspectionType: activeInspection.value,
        inspectionNumber: activeNumber.value,
        photoFileIds: activeForm.value.photos.filter(photo => !photo.missing).map(photo => photo.id),
        checklist,
        reinspectionAt: hasActiveFailures.value
          ? activeForm.value.reinspectionAt
          : null,
        otherNotes: activeForm.value.otherNotes.trim() || null,
        signatureSavedAt: activeForm.value.signatureSavedAt,
        signatures: activeForm.value.signatures,
      },
    })

    const normalizedRecord = normalizeRecords([savedRecord])[0]
    if (!normalizedRecord) throw new TypeError('安全檢查 API 未回傳已儲存紀錄')

    records.value = [
      ...(records.value ?? []).filter(record => record.inspectionNumber !== normalizedRecord.inspectionNumber),
      normalizedRecord,
    ]
    submitSuccess.value = `${activeLabel.value}紀錄已儲存。`
  }
  catch (cause) {
    submitError.value = responseMessage(cause)
  }
  finally {
    submitting.value = false
  }
}

async function openPhoto(photo: FileInfo) {
  try {
    const file = await $fetch<FileInfo>(`/api/files/${photo.id}`)
    const url = file.url ?? file.downloadUrl
    if (url) await navigateTo(url, { external: true, open: { target: '_blank', windowFeatures: { noopener: true } } })
    else submitError.value = '照片檔案不存在或已移除。'
  } catch (cause) {
    submitError.value = responseMessage(cause)
  }
}
</script>

<template>
  <div>
    <div v-if="loading" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else>
      <header class="mb-6 flex items-start justify-between gap-4">
        <div>
          <NuxtLink :to="backRoute" class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
            <LucideArrowLeft class="h-4 w-4" />
            返回活動詳情
          </NuxtLink>
          <h1 class="text-2xl font-bold text-gray-900">安全檢查</h1>
          <p v-if="activityName || organizationName" class="mt-1 text-sm text-gray-500">
            {{ activityName }}<template v-if="activityName && organizationName"> · </template>{{ organizationName }}
          </p>
        </div>
        <button
          v-if="canModifyActive"
          type="button"
          class="mt-1 inline-flex shrink-0 items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-medium text-amber-800 transition-colors hover:bg-amber-50"
          @click="openResetModal"
        >
          <LucidePencil class="h-4 w-4" />
          修改{{ activeLabel }}
        </button>
      </header>

      <div v-if="recordsError" class="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        無法載入安全檢查紀錄，請重新整理後再試。
      </div>

      <section class="mb-5 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          class="rounded-xl border p-4 text-left transition-colors"
          :class="activeInspection === 'initial' ? 'border-teal-600 bg-teal-50' : 'border-gray-200 bg-white hover:border-teal-300'"
          :disabled="submitting || resetting || uploadingPhotos"
          @click="selectInspection(0)"
        >
          <div class="flex items-center justify-between gap-3">
            <span class="font-semibold text-gray-900">初檢</span>
            <span class="rounded-full px-2 py-1 text-xs" :class="initialRecord ? 'bg-white text-teal-700' : 'bg-gray-100 text-gray-500'">
              {{ inspectionResult(initialRecord) }}
            </span>
          </div>
          <p class="mt-2 text-sm text-gray-500">逐項確認全部安全檢查內容。</p>
        </button>

        <button
          v-for="record in reinspectionRecords"
          :key="record.id"
          type="button"
          :disabled="submitting || resetting || uploadingPhotos"
          class="rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55"
          :class="activeNumber === record.inspectionNumber ? 'border-amber-600 bg-amber-50' : 'border-gray-200 bg-white hover:border-amber-300'"
          @click="selectInspection(record.inspectionNumber)"
        >
          <div class="flex items-center justify-between gap-3">
            <span class="font-semibold text-gray-900">{{ inspectionLabel(record.inspectionNumber) }}</span>
            <span class="rounded-full bg-white px-2 py-1 text-xs text-amber-700">
              {{ inspectionResult(record) }}
            </span>
          </div>
          <p class="mt-2 text-sm text-gray-500">
            {{ formatDateTime(record.timestamp) }}
          </p>
        </button>
        <button v-if="canReinspect" type="button" :disabled="submitting || resetting || uploadingPhotos" class="rounded-xl border border-dashed border-amber-400 p-4 text-left text-amber-800 disabled:opacity-50" :class="activeNumber === nextNumber ? 'bg-amber-50' : 'bg-white'" @click="selectInspection(nextNumber)">
          <span class="font-semibold">{{ forms[nextNumber] ? '繼續填寫' : '新增複檢' }}：{{ inspectionLabel(nextNumber) }}</span>
          <p class="mt-2 text-sm">接續前次 {{ latestRecord?.failureReasons.length }} 項待改善內容。</p>
        </button>
      </section>
      <p v-if="latestRecord && !latestRecord.failureReasons.length" class="mb-4 text-sm text-emerald-700">最新一次檢查已全部符合，無須新增複檢。</p>

      <div v-if="activeRecord" class="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-700">
        <template v-if="activitySearchReadOnly">
          {{ activeLabel }}已儲存，可檢視檢查內容及簽名。
        </template>
        <template v-else-if="!canModifyActive">
          {{ activeLabel }}已有後續複檢紀錄，僅可查看；如需調整，請由最新一次檢查開始修改。
        </template>
        <template v-else>
          {{ activeLabel }}已儲存並鎖定；如需調整，請使用右上角的「修改{{ activeLabel }}」。
        </template>
      </div>
      <div v-if="activeInspection === 'reinspection'" class="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        {{ activeLabel }}需複查 {{ visibleDefinitions.length }} 項前次待改善內容。
        <span v-if="previousRecord?.reinspectionTime">預定複檢：{{ formatDate(previousRecord.reinspectionTime) }}</span>
      </div>

      <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div class="border-b border-gray-100 px-5 py-4">
          <h2 class="font-semibold text-gray-900">{{ activeInspection === 'initial' ? '初檢項目' : '待改善項目複檢' }}</h2>
          <p class="mt-1 text-sm text-gray-500">每一項皆須選擇符合或待改善；戶外項目可選不適用，「其他」請選擇無或待改善。</p>
        </div>

        <ol class="divide-y divide-gray-100">
          <li v-for="definition in visibleDefinitions" :key="definition.key" class="p-5">
            <div class="flex gap-3">
              <span
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors"
                :class="checklistIndicatorClass(definition.key)"
              >
                <LucideCheck v-if="isChecklistItemCompliant(definition.key)" class="h-4 w-4" aria-label="已完成" />
                <template v-else>{{ checklistNumber(definition.key) }}</template>
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="font-medium text-gray-900">{{ definition.label }}</p>
                  <label v-if="definition.quantityUnit" class="inline-flex items-center gap-2 text-sm text-gray-600">
                    共
                    <input
                      v-model.number="activeForm.checklist[definition.key].quantity"
                      type="number"
                      min="0"
                      max="9999"
                      :disabled="isReadOnly"
                      class="w-24 rounded-lg border border-gray-300 px-3 py-1.5 text-right focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:bg-gray-100"
                    >
                    {{ definition.quantityUnit }}
                  </label>
                </div>

                <div class="mt-3 flex flex-wrap gap-2">
                  <button
                    v-if="definition.key !== 'other'"
                    type="button"
                    :disabled="isReadOnly"
                    class="rounded-lg border px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed"
                    :class="statusButtonClass(definition.key, 'passed')"
                    @click="setStatus(definition.key, 'passed')"
                  >符合</button>
                  <button
                    v-if="definition.key === 'other'"
                    type="button"
                    :disabled="isReadOnly"
                    class="rounded-lg border px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed"
                    :class="statusButtonClass(definition.key, 'notApplicable')"
                    @click="setStatus(definition.key, 'notApplicable')"
                  >無</button>
                  <button
                    type="button"
                    :disabled="isReadOnly"
                    class="rounded-lg border px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed"
                    :class="statusButtonClass(definition.key, 'failed')"
                    @click="setStatus(definition.key, 'failed')"
                  >待改善</button>
                  <button
                    v-if="definition.allowNotApplicable && definition.key !== 'other'"
                    type="button"
                    :disabled="isReadOnly"
                    class="rounded-lg border px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed"
                    :class="statusButtonClass(definition.key, 'notApplicable')"
                    @click="setStatus(definition.key, 'notApplicable')"
                  >不適用</button>
                </div>

                <textarea
                  v-if="activeForm.checklist[definition.key].status === 'failed'"
                  v-model="activeForm.checklist[definition.key].note"
                  rows="2"
                  :disabled="isReadOnly"
                  :placeholder="definition.key === 'other' ? '請填寫待改善事項（必填）' : '待改善說明（選填）'"
                  class="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:bg-gray-100"
                />

                <ul
                  v-if="!isReadOnly && checklistItemIssues[definition.key].length"
                  class="mt-3 space-y-1 text-xs text-red-600"
                >
                  <li
                    v-for="issue in checklistItemIssues[definition.key]"
                    :key="issue"
                    class="flex items-center gap-1.5"
                  >
                    <LucideCircleAlert class="h-3.5 w-3.5 shrink-0" />
                    {{ issue }}
                  </li>
                </ul>
              </div>
            </div>
          </li>
        </ol>
      </section>

      <section v-if="hasActiveFailures" class="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-5">
        <label class="mb-2 block text-sm font-semibold text-amber-900">預定下次複檢日期</label>
        <FormDateInput v-model="activeForm.reinspectionAt" required :disabled="isReadOnly" class="w-full" />
        <p class="mt-2 text-xs text-amber-700">有待改善項目時必填，下次複檢只會列出本次尚未改善的項目。</p>
        <p v-if="!isReadOnly && !activeForm.reinspectionAt" class="mt-1 flex items-center gap-1.5 text-xs text-red-600">
          <LucideCircleAlert class="h-3.5 w-3.5" />
          請設定預定複檢日期
        </p>
      </section>

      <section class="mt-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <label class="mb-2 block text-sm font-medium text-gray-700">其他安全檢查事項</label>
        <textarea
          v-model="activeForm.otherNotes"
          rows="3"
          :disabled="isReadOnly"
          placeholder="可補充現場狀況或處理說明"
          class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:bg-gray-100"
        />
      </section>

      <section class="mt-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-1 font-semibold text-gray-900">{{ activeLabel }}簽名</h2>
        <p v-if="!activitySearchReadOnly" class="mb-4 text-sm text-gray-500">申請單位與場務皆完成簽名後，才可儲存本次檢查。</p>
        <div class="grid items-start gap-4 md:grid-cols-2">
          <div>
            <SignaturePad
              :key="`applicant-${activeNumber}-${isReadOnly}`"
              v-model="activeForm.signatures.applicant"
              @save="activeForm.signatureSavedAt.applicant = toTaipeiTimestamp()"
              label="申請單位簽名"
              :disabled="isReadOnly"
              fluid
            />
            <p v-if="activeForm.signatures.applicant" class="mt-2 text-xs text-gray-500">
              簽署時間：<time v-if="activeForm.signatureSavedAt.applicant" :datetime="activeForm.signatureSavedAt.applicant">
                {{ formatDateTime(activeForm.signatureSavedAt.applicant) }}
              </time>
              <template v-else>未記錄</template>
            </p>
            <p v-else-if="!isReadOnly" class="mt-2 flex items-center gap-1.5 text-xs text-red-600">
              <LucideCircleAlert class="h-3.5 w-3.5" />
              請完成申請單位簽名
            </p>
          </div>
          <div>
            <SignaturePad
              :key="`venueOps-${activeNumber}-${isReadOnly}`"
              v-model="activeForm.signatures.venueOps"
              @save="activeForm.signatureSavedAt.venueOps = toTaipeiTimestamp()"
              label="場務簽名"
              :disabled="isReadOnly"
              fluid
            />
            <p v-if="activeForm.signatures.venueOps" class="mt-2 text-xs text-gray-500">
              簽署時間：<time v-if="activeForm.signatureSavedAt.venueOps" :datetime="activeForm.signatureSavedAt.venueOps">
                {{ formatDateTime(activeForm.signatureSavedAt.venueOps) }}
              </time>
              <template v-else>未記錄</template>
            </p>
            <p v-else-if="!isReadOnly" class="mt-2 flex items-center gap-1.5 text-xs text-red-600">
              <LucideCircleAlert class="h-3.5 w-3.5" />
              請完成場務簽名
            </p>
          </div>
        </div>
      </section>

      <section class="mt-4 rounded-xl border border-gray-200 bg-white p-5">
        <h2 class="mb-3 font-semibold text-gray-900">{{ activeLabel }}照片（選填）</h2>
        <FileUpload v-if="!isReadOnly" :key="activeNumber" :model-value="activeForm.photos" multiple accept=".jpg,.jpeg,.png,.gif,.webp" :application-id="activityId" @update:model-value="activeForm.photos = Array.isArray($event) ? $event : []" @preview="openPhoto" @download="openPhoto" />
        <div v-else class="flex flex-wrap gap-3">
          <template v-for="(photo, index) in activeForm.photos" :key="photo.id">
            <span v-if="photo.missing" class="rounded border px-3 py-2 text-sm text-amber-700">照片 {{ index + 1 }} 已清除</span>
            <button v-else type="button" class="rounded border px-3 py-2 text-sm text-teal-700" @click="openPhoto(photo)">查看照片 {{ index + 1 }}</button>
          </template>
          <p v-if="!activeForm.photos.length" class="text-sm text-gray-500">未附照片</p>
        </div>
      </section>
      <div v-if="activeRecord?.timestamp" class="mt-3 text-right text-xs text-gray-500">
        最後儲存：{{ formatDateTime(activeRecord.timestamp) }}
      </div>
      <div v-if="submitError" class="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{{ submitError }}</div>
      <div v-if="submitSuccess" class="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{{ submitSuccess }}</div>

      <button
        v-if="!isReadOnly"
        type="button"
        :disabled="submitting"
        class="mt-4 w-full rounded-xl bg-teal-700 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
        @click="submitInspection"
      >
        <LucideLoader2 v-if="submitting" class="mr-2 inline h-4 w-4 animate-spin" />
        儲存{{ activeLabel }}紀錄
      </button>
    </template>

    <div
      v-if="!activitySearchReadOnly && resetTarget !== null"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-safety-title"
      tabindex="-1"
      @click.self="closeResetModal"
      @keydown.esc="closeResetModal"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div class="flex items-start gap-3">
          <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
            <LucideTriangleAlert class="h-5 w-5" />
          </span>
          <div>
            <h2 id="reset-safety-title" class="text-lg font-semibold text-gray-900">
              確定要修改{{ inspectionLabel(resetTarget) }}嗎？
            </h2>
            <p class="mt-2 text-sm leading-6 text-gray-600">
              確認後會保留原本的檢查內容並開放調整，但申請單位與場務的原簽名都會清除。
            </p>
            <p class="mt-2 text-sm font-medium text-amber-800">
              內容修改後，雙方必須重新簽名才可再次儲存。
            </p>
          </div>
        </div>

        <div v-if="resetError" class="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {{ resetError }}
        </div>

        <div class="mt-6 flex justify-end gap-3">
          <button
            type="button"
            :disabled="resetting"
            class="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50"
            @click="closeResetModal"
          >
            取消
          </button>
          <button
            type="button"
            :disabled="resetting"
            class="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
            @click="confirmReset"
          >
            <LucideLoader2 v-if="resetting" class="h-4 w-4 animate-spin" />
            確認並開始修改
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
