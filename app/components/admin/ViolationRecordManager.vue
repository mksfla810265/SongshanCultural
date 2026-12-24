<script setup lang="ts">
import FormDateInput from '~/components/form/FormDateInput.vue'
import UnitSignatureSet from '~/components/form/UnitSignatureSet.vue'
import { handleCaseClosureLockedError } from '~/utils/apiError'
import { preparePrintAssets } from '~/utils/printAssets'
import { ACTIVITY_SEARCH_PATHS, ACTIVITY_SEARCH_ROLES, getActivitySearchBasePath, OPERATIONS_ACTIVITY_SEARCH_API, type ActivitySearchPath } from '~~/shared/constants/activity-search'

type DocumentType = 'advisory' | 'contract'
type ModalStep = 'type' | 'form'
type ViolationSignatureKey = 'reinspectionPerson' | 'representative'
type ViolationSignatures = Record<ViolationSignatureKey, string>
type ViolationSignatureSaved = Record<ViolationSignatureKey, boolean>
type ViolationSignatureSavedAt = Record<ViolationSignatureKey, string | null>

interface ActivitySummary {
  activityName?: string | null
  organizationName?: string | null
  moveInStartDate?: string | null
  activityStartDate?: string | null
  activityEndDate?: string | null
  moveOutEndDate?: string | null
  basicInfo?: {
    activityName?: string | null
    organizationName?: string | null
    moveInStartDate?: string | null
    activityStartDate?: string | null
    activityEndDate?: string | null
    moveOutEndDate?: string | null
  } | null
}

interface ViolationRecord {
  id: number | string
  documentType: DocumentType
  advisoryNumber: string | null
  contractNumber: string | null
  issuedOn: string
  improvementDeadline: string | null
  reason: string
  violationItems: string[]
  otherViolation: string | null
  issuedBy: string
  description: string | null
  reinspectionPerson: string | null
  representative: string | null
  signatures?: Partial<ViolationSignatures> | null
  signatureSaved?: Partial<ViolationSignatureSaved> | null
  signatureSavedAt?: Partial<ViolationSignatureSavedAt> | null
  penaltyAmount: number | null
  createdAt: string | null
  updatedAt: string | null
}

interface PrintSelection {
  scope: 'single' | 'all'
  recordId?: string
}

interface PendingSignature {
  recordId: string
  key: ViolationSignatureKey
}

const props = withDefaults(defineProps<{
  activityId: string
  basePath: '/admin/operations' | ActivitySearchPath | '/apply'
  date?: string
  readOnly?: boolean
  activityApiPath?: string
  recordsApiPath?: string
  backLabel?: string
}>(), {
  readOnly: false,
  backLabel: '返回活動詳情',
})

const defaultReason = '履約單位因違反【松山文創園區 場地作業管理要點】之規定，請於期限內完成改善。若未進行改善或二次舉發，將開立【場域管理檢查紀錄表】依約計罰。'
const CONTRACT_PENALTY_AMOUNT = 4000
const violationOptions = [
  '於建築體、結構及管線進行釘、敲、槌、漆、接觸、吊掛等任何有破壞疑慮之工法。',
  '於園區內吸菸、使用任何形式之明火(噴燈、瓦斯、焊接、打火機、蠟燭...等)',
  '搬運貨物未直接運送進場地(車輛)內，佔用公共區域，影響通行。',
  '未安排工作人員進行動線管制，排隊人潮佔用公共區域，影響環境秩序、安全。',
  '結構、裝置、擺放物遮蔽園區消防栓、機電設備、機房、空調開關。',
  '使用範圍內避難方向燈、緊急照明燈、滅火器等未依消防相關法規於明顯處配置。',
  '未偕同園區機電人員進行用電安全檢核，自行接拆園區電力設備及線路。',
  '於室內使用布幕、地毯、人工草皮等配置，未現場檢附防焰標章。',
  '於工區內置放、飲用酒精性飲料及嚼食檳榔，及未禁止有醉意之人員進行工作。',
]
const printCopies = [
  { key: 'management', label: '管理單位聯' },
  { key: 'contractor', label: '履約單位聯' },
] as const
const signatureKeys: ViolationSignatureKey[] = [
  'reinspectionPerson',
  'representative',
]
const signatureUnits = [
  { key: 'reinspectionPerson', label: '場務單位' },
  { key: 'representative', label: '申請/履約單位' },
]

const authStore = useAuthStore()
const activitySearchReadOnly = useActivitySearchReadOnly()
const operationsSearch = useOperationsActivitySearch()
const readOnly = computed(() => props.readOnly || activitySearchReadOnly.value)
const hasOperationsRole = computed(() => authStore.roles.some(role => ['operations_manager', 'operations_staff'].includes(role)))
const hasVenueOpsRole = computed(() => authStore.roles.includes('venue_ops'))
const canCreateRecords = computed(() =>
  !readOnly.value && props.basePath !== '/apply' && (
    hasOperationsRole.value
    || hasVenueOpsRole.value
    || (getActivitySearchBasePath(props.basePath) && authStore.roles.some(role => ACTIVITY_SEARCH_ROLES.includes(role)))
  ),
)
const canEditRecords = computed(() => canCreateRecords.value)
const disabledSignatureKeys = computed<string[]>(() => {
  if (props.basePath === '/admin/operations' || props.basePath === ACTIVITY_SEARCH_PATHS.operations) {
    return signatureKeys
  }

  return props.basePath === ACTIVITY_SEARCH_PATHS.venueOps && hasVenueOpsRole.value ? [] : ['reinspectionPerson']
})

const activityEndpoint = computed(() => props.activityApiPath || `/api/admin/venue-ops/activities/${props.activityId}`)
const recordsEndpoint = computed(() => props.recordsApiPath || `${activityEndpoint.value}/violation`)
const recordsWriteEndpoint = computed(() => props.basePath === '/admin/operations' && !props.recordsApiPath
  ? `/api/admin/operations/activities/${props.activityId}/violation`
  : recordsEndpoint.value)
const backRoute = computed(() => ({
  path: `${props.basePath}/${props.activityId}`,
  query: props.date ? { date: props.date } : undefined,
}))

const {
  data: activity,
  refresh: refreshActivity,
} = useFetch<ActivitySummary>(computed(() => operationsSearch.value
  ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${props.activityId}`
  : activityEndpoint.value))
const {
  data: records,
  error: recordsError,
  refresh: refreshRecords,
} = useFetch<ViolationRecord[]>(computed(() => operationsSearch.value
  ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${props.activityId}/sections/violation`
  : recordsEndpoint.value), {
  default: () => [],
  transform: normalizeRecords,
})

const allRecords = computed(() => records.value ?? [])
const advisoryRecords = computed(() => allRecords.value.filter(record => record.documentType === 'advisory'))
const contractRecords = computed(() => allRecords.value.filter(record => record.documentType === 'contract'))
const activityName = computed(() => activity.value?.activityName || activity.value?.basicInfo?.activityName || null)
const organizationName = computed(() => activity.value?.organizationName || activity.value?.basicInfo?.organizationName || null)
const loadError = computed(() => recordsError.value)
const hasRecords = computed(() => allRecords.value.length > 0)
const totalPenaltyAmount = computed(() => contractRecords.value.reduce(
  total => total + CONTRACT_PENALTY_AMOUNT,
  0,
))
const sections = computed(() => [
  {
    type: 'advisory' as const,
    title: '勸導單',
    description: '依場地作業管理要點通知改善並完成雙方簽名。',
    emptyText: '目前沒有勸導單。',
    records: advisoryRecords.value,
  },
  {
    type: 'contract' as const,
    title: '履約單',
    description: '記錄履約違規事由，並依履約單張數統計罰則金額。',
    emptyText: '目前沒有履約單。',
    records: contractRecords.value,
  },
])

const expandedRecordIds = reactive<Record<DocumentType, string | null>>({
  advisory: null,
  contract: null,
})
const isCreateModalOpen = ref(false)
const modalStep = ref<ModalStep>('type')
const submitting = ref(false)
const submitError = ref('')
const editingRecordId = ref<string | null>(null)
const pendingDeleteRecord = ref<ViolationRecord | null>(null)
const deletingRecordId = ref<string | null>(null)
const deleteError = ref('')
const form = reactive({
  documentType: null as DocumentType | null,
  issuedOn: '',
  improvementDeadline: '',
  reason: '',
  violationItems: [] as string[],
  includeOther: false,
  otherViolation: '',
  issuedBy: '',
  description: '',
})

const selectedTypeLabel = computed(() => form.documentType === 'contract' ? '履約單' : '勸導單')
const isEditing = computed(() => editingRecordId.value !== null)
const formActionLabel = computed(() => isEditing.value ? '編輯' : '新增')
const hasSelectedViolation = computed(() => (
  form.violationItems.length > 0
  || (form.includeOther && Boolean(form.otherViolation.trim()))
))
const canSubmit = computed(() => {
  if (!form.documentType || !form.issuedOn || !form.reason.trim() || !form.issuedBy.trim()) return false

  if (form.documentType === 'contract') return true

  return Boolean(
    form.improvementDeadline
    && form.improvementDeadline >= form.issuedOn
    && hasSelectedViolation.value,
  )
})

const pendingSignature = ref<PendingSignature | null>(null)
const savingSignature = ref<string | null>(null)
const signatureError = ref('')
const signatureSuccess = ref<PendingSignature | null>(null)
const signatureDrafts = reactive<Record<string, ViolationSignatures>>({})

const printSelection = ref<PrintSelection | null>(null)
const isPrinting = ref(false)
const printableRecords = computed(() => {
  if (!printSelection.value) return []
  if (printSelection.value.scope === 'all') return allRecords.value

  return allRecords.value.filter(record => recordId(record) === printSelection.value?.recordId)
})

function recordId(record: ViolationRecord) {
  return String(record.id)
}

function recordNumber(record: ViolationRecord) {
  return record.documentType === 'contract'
    ? record.contractNumber || '-'
    : record.advisoryNumber || '-'
}

function blankSignatures(): ViolationSignatures {
  return {
    reinspectionPerson: '',
    representative: '',
  }
}

function blankSignatureSaved(): ViolationSignatureSaved {
  return {
    reinspectionPerson: false,
    representative: false,
  }
}

function blankSignatureSavedAt(): ViolationSignatureSavedAt {
  return {
    reinspectionPerson: null,
    representative: null,
  }
}

function normalizeSignatures(value?: Partial<ViolationSignatures> | null): ViolationSignatures {
  const source = value ?? {}

  return {
    reinspectionPerson: source.reinspectionPerson || '',
    representative: source.representative || '',
  }
}

function normalizeSignatureSaved(value?: Partial<ViolationSignatureSaved> | null): ViolationSignatureSaved {
  const source = value ?? {}

  return {
    reinspectionPerson: Boolean(source.reinspectionPerson),
    representative: Boolean(source.representative),
  }
}

function normalizeSignatureSavedAt(value?: Partial<ViolationSignatureSavedAt> | null): ViolationSignatureSavedAt {
  const source = value ?? {}

  return {
    reinspectionPerson: source.reinspectionPerson || null,
    representative: source.representative || null,
  }
}

function recordSignatures(record: ViolationRecord) {
  return normalizeSignatures(record.signatures)
}

function recordSignatureSaved(record: ViolationRecord) {
  return normalizeSignatureSaved(record.signatureSaved)
}

function recordSignatureSavedAt(record: ViolationRecord) {
  return normalizeSignatureSavedAt(record.signatureSavedAt)
}

function normalizeRecord(value: unknown): ViolationRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('違規紀錄 API 回傳格式錯誤')
  }

  const record = value as ViolationRecord
  return {
    ...record,
    documentType: record.documentType === 'contract' ? 'contract' : 'advisory',
    violationItems: Array.isArray(record.violationItems) ? record.violationItems : [],
    signatures: recordSignatures(record),
    signatureSaved: recordSignatureSaved(record),
    signatureSavedAt: recordSignatureSavedAt(record),
  }
}

function normalizeRecords(value: unknown): ViolationRecord[] {
  if (!Array.isArray(value)) {
    throw new TypeError('違規紀錄 API 回傳格式錯誤')
  }

  return value.map(normalizeRecord)
}

function signatureLabel(key: ViolationSignatureKey) {
  return signatureUnits.find(unit => unit.key === key)?.label ?? key
}

function signatureSavedCount(record: ViolationRecord) {
  const saved = recordSignatureSaved(record)
  return signatureKeys.filter(key => saved[key]).length
}

function signatureDraft(record: ViolationRecord) {
  return signatureDrafts[recordId(record)] ?? recordSignatures(record)
}

watch(records, (source) => {
  const activeRecordIds = new Set((source ?? []).map(recordId))

  for (const record of source ?? []) {
    const id = recordId(record)
    if (!signatureDrafts[id]) signatureDrafts[id] = recordSignatures(record)
  }

  for (const id of Object.keys(signatureDrafts)) {
    if (!activeRecordIds.has(id)) delete signatureDrafts[id]
  }
}, { immediate: true })

function selectedDateValue() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)

  return props.date && /^\d{4}-\d{2}-\d{2}$/.test(props.date)
    ? props.date
    : local.toISOString().slice(0, 10)
}

function resetForm() {
  form.documentType = null
  form.issuedOn = selectedDateValue()
  form.improvementDeadline = ''
  form.reason = ''
  form.violationItems = []
  form.includeOther = false
  form.otherViolation = ''
  form.issuedBy = ''
  form.description = ''
  editingRecordId.value = null
  submitError.value = ''
  signatureError.value = ''
}

function openCreateModal() {
  if (!canCreateRecords.value) return
  resetForm()
  modalStep.value = 'type'
  isCreateModalOpen.value = true
}

function openEditModal(record: ViolationRecord) {
  if (!canEditRecords.value) return

  resetForm()
  editingRecordId.value = recordId(record)
  form.documentType = record.documentType
  form.issuedOn = record.issuedOn.slice(0, 10)
  form.improvementDeadline = record.improvementDeadline?.slice(0, 10) || ''
  form.reason = record.reason
  form.violationItems = [...record.violationItems]
  form.includeOther = Boolean(record.otherViolation)
  form.otherViolation = record.otherViolation || ''
  form.issuedBy = record.issuedBy
  form.description = record.documentType === 'advisory' ? record.description || '' : ''
  modalStep.value = 'form'
  isCreateModalOpen.value = true
}

function selectDocumentType(type: DocumentType) {
  form.documentType = type
  form.reason = type === 'advisory' ? defaultReason : ''
  form.improvementDeadline = ''
  modalStep.value = 'form'
  submitError.value = ''
}

function returnToTypeSelection() {
  if (submitting.value || isEditing.value) return
  const issuedOn = form.issuedOn
  resetForm()
  form.issuedOn = issuedOn
  modalStep.value = 'type'
}

function closeCreateModal() {
  if (submitting.value) return
  isCreateModalOpen.value = false
  resetForm()
}

function toggleRecord(type: DocumentType, id: string) {
  expandedRecordIds[type] = expandedRecordIds[type] === id ? null : id
}

function responseMessage(cause: unknown, fallback: string) {
  if (handleCaseClosureLockedError(cause)) return ''
  const failure = cause as any
  const validationErrors = failure?.data?.errors
  const firstValidationError = validationErrors && Object.values(validationErrors).flat()[0]

  return String(firstValidationError || failure?.data?.message || failure?.message || fallback)
}

async function submitRecord() {
  if (!canCreateRecords.value || (isEditing.value && !canEditRecords.value)) return
  if (!canSubmit.value || !form.documentType) {
    submitError.value = form.documentType === 'contract'
      ? '請完整填寫發單日、違規事由及發單人員'
      : '請完整填寫發單日、改善期限、違規事項及執行人員'
    return
  }

  submitting.value = true
  submitError.value = ''

  try {
    const documentType = form.documentType
    const targetRecordId = editingRecordId.value
    const saved = await $fetch<ViolationRecord>(
      targetRecordId ? `${recordsWriteEndpoint.value}/${targetRecordId}` : recordsWriteEndpoint.value,
      {
        method: targetRecordId ? 'PUT' : 'POST',
        body: {
          documentType,
          issuedOn: form.issuedOn,
          improvementDeadline: documentType === 'advisory' ? form.improvementDeadline : null,
          reason: form.reason.trim(),
          violationItems: documentType === 'advisory' ? form.violationItems : [],
          otherViolation: documentType === 'advisory' && form.includeOther ? form.otherViolation.trim() : null,
          issuedBy: form.issuedBy.trim(),
          description: documentType === 'advisory' ? form.description.trim() || null : null,
        },
      },
    )

    const normalized = normalizeRecord(saved)
    records.value = targetRecordId
      ? allRecords.value.map(record => recordId(record) === targetRecordId ? normalized : record)
      : [normalized, ...allRecords.value]
    expandedRecordIds[documentType] = recordId(normalized)
    isCreateModalOpen.value = false
    resetForm()
  }
  catch (cause) {
    submitError.value = responseMessage(cause, `${formActionLabel.value}${selectedTypeLabel.value}失敗`)
  }
  finally {
    submitting.value = false
  }
}

function requestDeleteRecord(record: ViolationRecord) {
  if (!canEditRecords.value) return
  pendingDeleteRecord.value = record
  deleteError.value = ''
}

function closeDeleteConfirm() {
  if (deletingRecordId.value) return
  pendingDeleteRecord.value = null
  deleteError.value = ''
}

async function confirmDeleteRecord() {
  if (!canEditRecords.value) return
  const record = pendingDeleteRecord.value
  if (!record) return

  const id = recordId(record)
  deletingRecordId.value = id
  deleteError.value = ''

  try {
    await $fetch(`${recordsWriteEndpoint.value}/${id}`, { method: 'DELETE' })
    records.value = allRecords.value.filter(item => recordId(item) !== id)
    if (expandedRecordIds[record.documentType] === id) expandedRecordIds[record.documentType] = null
    delete signatureDrafts[id]
    pendingDeleteRecord.value = null
  }
  catch (cause) {
    deleteError.value = responseMessage(cause, `刪除${record.documentType === 'contract' ? '履約單' : '勸導單'}失敗`)
  }
  finally {
    deletingRecordId.value = null
  }
}

function requestRecordSignatureSave(record: ViolationRecord, key: string) {
  if (readOnly.value || disabledSignatureKeys.value.includes(key)) return
  const signatureKey = key as ViolationSignatureKey
  const signatures = signatureDraft(record)
  const saved = recordSignatureSaved(record)
  if (!signatureKeys.includes(signatureKey) || saved[signatureKey] || !signatures[signatureKey]) return

  signatureError.value = ''
  pendingSignature.value = { recordId: recordId(record), key: signatureKey }
}

function closeSignatureConfirm() {
  if (savingSignature.value) return
  pendingSignature.value = null
  signatureError.value = ''
}

async function confirmSaveSignature() {
  const pending = pendingSignature.value
  if (!pending || readOnly.value || disabledSignatureKeys.value.includes(pending.key)) return

  const savingKey = `${pending.recordId}:${pending.key}`
  savingSignature.value = savingKey
  signatureError.value = ''

  try {
    const record = allRecords.value.find(item => recordId(item) === pending.recordId)
    const signature = record ? signatureDraft(record)[pending.key] : ''
    if (!record || !signature) return

    const updated = await $fetch<ViolationRecord>(`${recordsWriteEndpoint.value}/${pending.recordId}/signature`, {
      method: 'POST',
      body: {
        key: pending.key,
        signature,
      },
    })
    const normalizedUpdated = normalizeRecord(updated)
    signatureDrafts[pending.recordId] = recordSignatures(normalizedUpdated)
    records.value = allRecords.value.map(item => (
      recordId(item) === pending.recordId ? normalizedUpdated : item
    ))

    pendingSignature.value = null
    signatureSuccess.value = pending
  }
  catch (cause) {
    signatureError.value = responseMessage(cause, `${signatureLabel(pending.key)}簽名儲存失敗`)
  }
  finally {
    savingSignature.value = null
  }
}

function closeSignatureSuccess() {
  signatureSuccess.value = null
}

function updateRecordSignatures(record: ViolationRecord, value: Record<string, string>) {
  signatureDrafts[recordId(record)] = normalizeSignatures(value as Partial<ViolationSignatures>)
}

function signatureSavingKey(recordIdValue: string) {
  const prefix = `${recordIdValue}:`
  return savingSignature.value?.startsWith(prefix)
    ? savingSignature.value.slice(prefix.length)
    : null
}

function formatDate(value?: string | null) {
  if (!value) return '—'
  return value.slice(0, 10).replaceAll('-', '/')
}

function contractPeriod() {
  const detail = activity.value?.basicInfo ?? activity.value
  const start = detail?.moveInStartDate || detail?.activityStartDate
  const end = detail?.moveOutEndDate || detail?.activityEndDate

  if (!start && !end) return '—'
  if (!end || start === end) return formatDate(start)
  if (!start) return formatDate(end)

  return `${formatDate(start)}～${formatDate(end)}`
}

function formatCurrency(value?: number | null) {
  return `NT$ ${Number(value ?? 0).toLocaleString('zh-TW')}`
}

function violationLines(record: ViolationRecord) {
  const lines = [...(record.violationItems ?? [])]
  if (record.otherViolation) lines.push(`其他：${record.otherViolation}`)
  return lines
}

function recordSummary(record: ViolationRecord) {
  return record.documentType === 'contract'
    ? record.reason.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
    : violationLines(record)[0] || record.reason
}

function signatureValue(record: ViolationRecord, key: ViolationSignatureKey) {
  return recordSignatures(record)[key]
}

function legacySignerName(record: ViolationRecord, key: ViolationSignatureKey) {
  return record[key] || ''
}

async function retryLoad() {
  await Promise.all([refreshActivity(), refreshRecords()])
}

async function printSelectedRecords(selection: PrintSelection) {
  if (import.meta.server || isPrinting.value) return

  isPrinting.value = true
  try {
    printSelection.value = selection
    await nextTick()
    await preparePrintAssets(document.getElementById('violation-print-area'))
    window.print()
  } finally {
    isPrinting.value = false
  }
}

async function printRecord(record: ViolationRecord) {
  await printSelectedRecords({ scope: 'single', recordId: recordId(record) })
}

async function printAll() {
  if (!hasRecords.value) return
  await printSelectedRecords({ scope: 'all' })
}

function clearPrintSelection() {
  printSelection.value = null
}

onMounted(() => window.addEventListener('afterprint', clearPrintSelection))
onBeforeUnmount(() => window.removeEventListener('afterprint', clearPrintSelection))
</script>

<template>
  <div>
    <div class="violation-screen">
      <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <NuxtLink
            :to="backRoute"
            class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
          >
            <LucideArrowLeft class="h-4 w-4" />
            {{ props.backLabel }}
          </NuxtLink>
          <h1 class="text-2xl font-bold text-gray-900">違規事項</h1>
          <p v-if="activity" class="mt-1 text-sm text-gray-500">
            {{ activityName || '未命名活動' }}
            <template v-if="organizationName"> · {{ organizationName }}</template>
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            :disabled="!hasRecords || isPrinting"
            class="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            @click="printAll"
          >
            <LucidePrinter class="h-4 w-4" />
            列印全部
          </button>
          <button
            v-if="canCreateRecords"
            type="button"
            class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-teal-800"
            @click="openCreateModal"
          >
            <LucidePlus class="h-4 w-4" />
            新增單據
          </button>
        </div>
      </div>

      <div v-if="loadError" class="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        <p>違規事項載入失敗，請稍後再試。</p>
        <button type="button" class="mt-3 font-medium underline" @click="retryLoad">重新載入</button>
      </div>

      <div v-else class="space-y-5">
        <section
          v-for="section in sections"
          :key="section.type"
          class="overflow-hidden rounded-2xl bg-white shadow-sm"
          :class="section.type === 'contract' ? 'border border-red-200' : 'border border-amber-200'"
        >
          <div
            class="flex flex-col gap-4 border-b p-5 sm:flex-row sm:items-center sm:justify-between"
            :class="section.type === 'contract' ? 'border-red-100 bg-red-50/70' : 'border-amber-100 bg-amber-50/70'"
          >
            <div class="flex items-start gap-3">
              <div
                class="rounded-xl p-2.5"
                :class="section.type === 'contract' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'"
              >
                <LucideFileWarning v-if="section.type === 'contract'" class="h-5 w-5" />
                <LucideMessageSquareWarning v-else class="h-5 w-5" />
              </div>
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-lg font-bold text-gray-900">{{ section.title }}</h2>
                  <span
                    class="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium ring-1"
                    :class="section.type === 'contract' ? 'text-red-700 ring-red-200' : 'text-amber-700 ring-amber-200'"
                  >
                    {{ section.records.length }} 筆
                  </span>
                </div>
                <p class="mt-1 text-sm text-gray-600">{{ section.description }}</p>
              </div>
            </div>

            <div v-if="section.type === 'contract' && totalPenaltyAmount > 0" class="rounded-xl border border-red-200 bg-white px-4 py-3 text-right shadow-sm">
              <p class="text-xs font-medium text-gray-500">罰則金額合計</p>
              <p class="mt-0.5 text-xl font-bold text-red-700">{{ formatCurrency(totalPenaltyAmount) }}</p>
            </div>
          </div>

          <div v-if="section.records.length" class="space-y-3 p-4 sm:p-5">
            <article
              v-for="record in section.records"
              :key="record.id"
              class="overflow-hidden rounded-xl border border-gray-200 bg-white"
            >
              <button
                type="button"
                class="flex w-full items-start justify-between gap-4 p-4 text-left hover:bg-gray-50"
                :aria-expanded="expandedRecordIds[section.type] === recordId(record)"
                :aria-controls="`violation-record-${record.id}`"
                @click="toggleRecord(section.type, recordId(record))"
              >
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs font-semibold text-gray-500">單號 {{ recordNumber(record) }}</span>
                    <span
                      class="rounded-full px-2 py-0.5 text-xs font-semibold"
                      :class="section.type === 'contract' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'"
                    >
                      {{ section.title }}
                    </span>
                    <span
                      v-if="section.type === 'contract'"
                      class="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700"
                    >
                      {{ formatCurrency(CONTRACT_PENALTY_AMOUNT) }}
                    </span>
                    <span
                      class="rounded-full px-2 py-0.5 text-xs font-medium"
                      :class="signatureSavedCount(record) === signatureKeys.length ? 'bg-green-50 text-green-700' : 'bg-blue-50 text-blue-700'"
                    >
                      簽名 {{ signatureSavedCount(record) }}/{{ signatureKeys.length }}
                    </span>
                  </div>
                  <p class="mt-2 line-clamp-2 font-semibold text-gray-900">{{ recordSummary(record) }}</p>
                  <p class="mt-1 text-xs text-gray-500">
                    發單日 {{ formatDate(record.issuedOn) }} · {{ record.issuedBy }} 開立
                    <template v-if="section.type === 'advisory'"> · 改善期限 {{ formatDate(record.improvementDeadline) }}</template>
                  </p>
                </div>
                <LucideChevronDown
                  class="mt-0.5 h-5 w-5 shrink-0 text-gray-400 transition-transform duration-300 motion-reduce:transition-none"
                  :class="{ 'rotate-180': expandedRecordIds[section.type] === recordId(record) }"
                />
              </button>

              <div
                :id="`violation-record-${record.id}`"
                class="grid transition-[grid-template-rows] duration-300 ease-in-out motion-reduce:transition-none"
                :class="expandedRecordIds[section.type] === recordId(record) ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
              >
                <div class="min-h-0 overflow-hidden">
                  <div class="space-y-5 border-t border-gray-100 p-5">
                    <section v-if="section.type === 'advisory'" class="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                      <dl class="grid gap-4 text-sm sm:grid-cols-3">
                        <div>
                          <dt class="text-gray-500">履約單位</dt>
                          <dd class="mt-1 font-medium text-gray-900">{{ organizationName || '—' }}</dd>
                        </div>
                        <div>
                          <dt class="text-gray-500">發單日</dt>
                          <dd class="mt-1 font-medium text-gray-900">{{ formatDate(record.issuedOn) }}</dd>
                        </div>
                        <div>
                          <dt class="text-gray-500">改善期限</dt>
                          <dd class="mt-1 font-medium text-gray-900">{{ formatDate(record.improvementDeadline) }}</dd>
                        </div>
                        <div class="sm:col-span-3">
                          <dt class="text-gray-500">事由</dt>
                          <dd class="mt-1 whitespace-pre-wrap leading-6 text-gray-900">{{ record.reason }}</dd>
                        </div>
                        <div class="sm:col-span-3">
                          <dt class="text-gray-500">違規事項</dt>
                          <dd class="mt-2">
                            <ul class="space-y-2">
                              <li v-for="item in violationLines(record)" :key="item" class="flex items-start gap-2 leading-6 text-gray-900">
                                <LucideCheckSquare2 class="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                                <span>{{ item }}</span>
                              </li>
                            </ul>
                          </dd>
                        </div>
                        <div>
                          <dt class="text-gray-500">執行人員</dt>
                          <dd class="mt-1 font-medium text-gray-900">{{ record.issuedBy }}</dd>
                        </div>
                        <div class="sm:col-span-2">
                          <dt class="text-gray-500">說明</dt>
                          <dd class="mt-1 whitespace-pre-wrap leading-6 text-gray-900">{{ record.description || '—' }}</dd>
                        </div>
                      </dl>
                    </section>

                    <section v-else class="rounded-xl border border-red-200 bg-red-50/50 p-4">
                      <dl class="grid gap-4 text-sm sm:grid-cols-4">
                        <div>
                          <dt class="text-gray-500">履約單號</dt>
                          <dd class="mt-1 font-medium text-gray-900">{{ recordNumber(record) }}</dd>
                        </div>
                        <div>
                          <dt class="text-gray-500">發單日</dt>
                          <dd class="mt-1 font-medium text-gray-900">{{ formatDate(record.issuedOn) }}</dd>
                        </div>
                        <div>
                          <dt class="text-gray-500">發單人員</dt>
                          <dd class="mt-1 font-medium text-gray-900">{{ record.issuedBy }}</dd>
                        </div>
                        <div>
                          <dt class="text-gray-500">罰則金額</dt>
                          <dd class="mt-1 text-lg font-bold text-red-700">{{ formatCurrency(CONTRACT_PENALTY_AMOUNT) }}</dd>
                        </div>
                        <div class="sm:col-span-4">
                          <dt class="text-gray-500">違規事由</dt>
                          <dd class="contract-rich-content mt-1 leading-6 text-gray-900" v-html="sanitizeRichText(record.reason)" />
                        </div>
                      </dl>
                    </section>

                    <section class="mt-4 space-y-3 border-t border-amber-100 pt-4">
                      <h4 class="text-sm font-semibold text-gray-900">簽核</h4>
                      <UnitSignatureSet
                        :model-value="signatureDraft(record)"
                        :units="signatureUnits"
                        :disabled="readOnly"
                        :disabled-keys="disabledSignatureKeys"
                        :saved-signatures="recordSignatureSaved(record)"
                        :saved-at="recordSignatureSavedAt(record)"
                        :saving-key="signatureSavingKey(recordId(record))"
                        @update:model-value="updateRecordSignatures(record, $event)"
                        @save-signature="requestRecordSignatureSave(record, $event)"
                      />
                    </section>

                    <div class="flex flex-wrap justify-end gap-2">
                      <button
                        v-if="canEditRecords"
                        type="button"
                        class="inline-flex items-center gap-2 rounded-lg border border-teal-200 px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
                        @click="openEditModal(record)"
                      >
                        <LucidePencil class="h-4 w-4" />
                        編輯
                      </button>
                      <button
                        v-if="canEditRecords"
                        type="button"
                        class="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
                        @click="requestDeleteRecord(record)"
                      >
                        <LucideTrash2 class="h-4 w-4" />
                        刪除
                      </button>
                      <button
                        type="button"
                        :disabled="isPrinting"
                        class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                        @click="printRecord(record)"
                      >
                        <LucidePrinter class="h-4 w-4" />
                        列印此{{ section.title }}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <div v-else class="p-10 text-center">
            <LucideClipboardList class="mx-auto h-10 w-10 text-gray-300" />
            <p class="mt-3 text-sm font-medium text-gray-700">{{ section.emptyText }}</p>
          </div>
        </section>
      </div>
    </div>

    <Teleport to="body">
      <Transition name="violation-modal">
        <div
          v-if="!readOnly && isCreateModalOpen"
          class="violation-modal fixed inset-0 z-50 flex items-center justify-center bg-gray-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="violation-modal-title"
        >
          <div v-if="modalStep === 'type'" class="w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div class="flex items-start justify-between gap-4 border-b border-gray-100 p-6">
              <div>
                <h2 id="violation-modal-title" class="text-xl font-bold text-gray-900">選擇單據類型</h2>
                <p class="mt-1 text-sm text-gray-500">勸導單與履約單皆可直接建立。</p>
              </div>
              <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600" @click="closeCreateModal">
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="grid auto-rows-fr items-stretch gap-4 p-6 sm:grid-cols-2">
              <button
                type="button"
                class="group flex h-full flex-col items-start rounded-2xl border-2 border-amber-200 p-5 text-left transition hover:border-amber-400 hover:bg-amber-50"
                @click="selectDocumentType('advisory')"
              >
                <div class="inline-flex rounded-xl bg-amber-100 p-3 text-amber-700">
                  <LucideMessageSquareWarning class="h-6 w-6" />
                </div>
                <h3 class="mt-4 text-lg font-bold text-gray-900">新增勸導單</h3>
                <p class="mt-2 text-sm leading-6 text-gray-600">填寫改善期限與違規項目，建立後由雙方完成簽名。</p>
              </button>

              <button
                type="button"
                class="group flex h-full flex-col items-start rounded-2xl border-2 border-red-200 p-5 text-left transition hover:border-red-400 hover:bg-red-50"
                @click="selectDocumentType('contract')"
              >
                <div class="inline-flex rounded-xl bg-red-100 p-3 text-red-700">
                  <LucideFileWarning class="h-6 w-6" />
                </div>
                <h3 class="mt-4 text-lg font-bold text-gray-900">新增履約單</h3>
                <p class="mt-2 text-sm leading-6 text-gray-600">使用格式化編輯器記錄履約違規事由。</p>
              </button>
            </div>
          </div>

          <form v-else class="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl" @submit.prevent="submitRecord">
            <div class="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-gray-100 bg-white p-6">
              <div class="flex items-start gap-3">
                <button v-if="!isEditing" type="button" :disabled="submitting" class="mt-0.5 rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50" @click="returnToTypeSelection">
                  <LucideArrowLeft class="h-5 w-5" />
                </button>
                <div>
                  <h2 id="violation-modal-title" class="text-xl font-bold text-gray-900">{{ formActionLabel }}{{ selectedTypeLabel }}</h2>
                  <p class="mt-1 text-sm text-gray-500">
                    {{ form.documentType === 'contract' ? '列印版型依場域管理檢查紀錄表。' : '列印版型依場域管理檢查勸導單。' }}
                  </p>
                </div>
              </div>
              <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600" @click="closeCreateModal">
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="space-y-6 p-6">
              <div class="rounded-xl border border-teal-100 bg-teal-50 px-4 py-3 text-sm">
                <span class="text-gray-500">履約單位：</span>
                <span class="font-semibold text-gray-900">{{ organizationName || '未填寫' }}</span>
              </div>

              <div class="grid gap-4" :class="form.documentType === 'advisory' ? 'sm:grid-cols-2' : ''">
                <div>
                  <label for="violation-issued-on" class="mb-1.5 block text-sm font-medium text-gray-700">發單日</label>
                  <FormDateInput id="violation-issued-on" v-model="form.issuedOn" required class="w-full" />
                </div>
                <div v-if="form.documentType === 'advisory'">
                  <label for="violation-deadline" class="mb-1.5 block text-sm font-medium text-gray-700">改善期限</label>
                  <FormDateInput id="violation-deadline" v-model="form.improvementDeadline" :min="form.issuedOn" required class="w-full" />
                </div>
              </div>

              <div>
                <label for="violation-reason" class="mb-1.5 block text-sm font-medium text-gray-700">
                  {{ form.documentType === 'contract' ? '違規事由' : '事由' }}
                </label>
                <LimitedQuillEditor
                  v-if="form.documentType === 'contract'"
                  v-model="form.reason"
                  :disabled="submitting"
                  placeholder="請完整說明履約單位的違規事由"
                />
                <textarea
                  v-else
                  id="violation-reason"
                  v-model="form.reason"
                  rows="4"
                  maxlength="5000"
                  required
                  class="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-sm leading-6 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <fieldset v-if="form.documentType === 'advisory'">
                <legend class="text-sm font-medium text-gray-700">違規事項</legend>
                <p class="mt-1 text-xs text-gray-500">可複選，項目內容已依勸導單附件更新。</p>
                <div class="mt-3 space-y-2 rounded-xl border border-gray-200 p-4">
                  <label
                    v-for="item in violationOptions"
                    :key="item"
                    class="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 text-sm leading-6 text-gray-800 hover:bg-gray-50"
                  >
                    <input
                      v-model="form.violationItems"
                      type="checkbox"
                      :value="item"
                      class="mt-1 h-4 w-4 shrink-0 rounded border-gray-300 text-teal-700 focus:ring-teal-500"
                    />
                    <span>{{ item }}</span>
                  </label>

                  <div class="border-t border-gray-100 pt-3">
                    <label class="flex cursor-pointer items-center gap-3 text-sm font-medium text-gray-800">
                      <input v-model="form.includeOther" type="checkbox" class="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-500" />
                      其他
                    </label>
                    <textarea
                      v-if="form.includeOther"
                      v-model="form.otherViolation"
                      rows="3"
                      maxlength="1000"
                      required
                      placeholder="請輸入其他違規事項"
                      class="mt-3 w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  </div>
                </div>
              </fieldset>

              <div class="grid gap-4 sm:grid-cols-3">
                <div>
                  <label for="violation-issued-by" class="mb-1.5 block text-sm font-medium text-gray-700">
                    {{ form.documentType === 'contract' ? '發單人員' : '執行人員' }}
                  </label>
                  <input
                    id="violation-issued-by"
                    v-model="form.issuedBy"
                    type="text"
                    maxlength="255"
                    required
                    placeholder="請輸入姓名"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
                <div v-if="form.documentType === 'advisory'" class="sm:col-span-2">
                  <label for="violation-description" class="mb-1.5 block text-sm font-medium text-gray-700">說明</label>
                  <textarea
                    id="violation-description"
                    v-model="form.description"
                    rows="3"
                    maxlength="5000"
                    placeholder="可填寫現況、改善方式或補充說明"
                    class="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-sm leading-6 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>

              <p v-if="submitError" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ submitError }}</p>
            </div>

            <div class="sticky bottom-0 flex flex-col-reverse gap-3 border-t border-gray-100 bg-white p-6 sm:flex-row sm:justify-end">
              <button type="button" :disabled="submitting" class="rounded-lg px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50" @click="closeCreateModal">取消</button>
              <button
                type="submit"
                :disabled="!canSubmit || submitting"
                class="inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                :class="form.documentType === 'contract' ? 'bg-red-700 hover:bg-red-800' : 'bg-teal-700 hover:bg-teal-800'"
              >
                <LucideLoader2 v-if="submitting" class="h-4 w-4 animate-spin" />
                {{ isEditing ? '儲存修改' : `建立${selectedTypeLabel}` }}
              </button>
            </div>
          </form>
        </div>
      </Transition>

      <Transition name="violation-modal">
        <div
          v-if="canEditRecords && pendingDeleteRecord"
          class="violation-modal fixed inset-0 z-[60] flex items-center justify-center bg-gray-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="violation-delete-confirm-title"
          @click.self="closeDeleteConfirm"
        >
          <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div class="flex items-start gap-3">
              <div class="rounded-full bg-red-100 p-2 text-red-700">
                <LucideTrash2 class="h-5 w-5" />
              </div>
              <div>
                <h2 id="violation-delete-confirm-title" class="text-lg font-bold text-gray-900">
                  確認刪除{{ pendingDeleteRecord.documentType === 'contract' ? '履約單' : '勸導單' }}
                </h2>
                <p class="mt-2 text-sm leading-6 text-gray-600">
                  即將刪除單號 <strong>{{ recordNumber(pendingDeleteRecord) }}</strong>，刪除後無法復原。
                </p>
              </div>
            </div>
            <p v-if="deleteError" class="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ deleteError }}</p>
            <div class="mt-6 flex justify-end gap-3">
              <button type="button" :disabled="!!deletingRecordId" class="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50" @click="closeDeleteConfirm">
                取消
              </button>
              <button type="button" :disabled="!!deletingRecordId" class="inline-flex items-center gap-2 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50" @click="confirmDeleteRecord">
                <LucideLoader2 v-if="deletingRecordId" class="h-4 w-4 animate-spin" />
                確認刪除
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <Transition name="violation-modal">
        <div
          v-if="!readOnly && pendingSignature"
          class="violation-modal fixed inset-0 z-[60] flex items-center justify-center bg-gray-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="violation-signature-confirm-title"
          @click.self="closeSignatureConfirm"
        >
          <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div class="flex items-start gap-3">
              <div class="rounded-full bg-amber-100 p-2 text-amber-700">
                <LucidePenLine class="h-5 w-5" />
              </div>
              <div>
                <h2 id="violation-signature-confirm-title" class="text-lg font-bold text-gray-900">確認儲存簽名</h2>
                <p class="mt-2 text-sm leading-6 text-gray-600">請確認「{{ signatureLabel(pendingSignature.key) }}」簽名是否正確。</p>
                <p class="mt-1 text-sm font-medium text-red-600">儲存成功後不得清除或重新簽名。</p>
              </div>
            </div>
            <p v-if="signatureError" class="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ signatureError }}</p>
            <div class="mt-6 flex justify-end gap-3">
              <button type="button" :disabled="!!savingSignature" class="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50" @click="closeSignatureConfirm">取消</button>
              <button type="button" :disabled="!!savingSignature" class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50" @click="confirmSaveSignature">
                <LucideLoader2 v-if="savingSignature" class="h-4 w-4 animate-spin" />
                確認儲存
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <Transition name="violation-modal">
        <div
          v-if="!readOnly && signatureSuccess"
          class="violation-modal fixed inset-0 z-[60] flex items-center justify-center bg-gray-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="violation-signature-success-title"
          @click.self="closeSignatureSuccess"
        >
          <div class="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
            <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-green-700">
              <LucideCircleCheck class="h-7 w-7" />
            </div>
            <h2 id="violation-signature-success-title" class="mt-4 text-lg font-bold text-gray-900">簽名已儲存</h2>
            <p class="mt-2 text-sm text-gray-600">「{{ signatureLabel(signatureSuccess.key) }}」簽名已正確記錄。</p>
            <button type="button" class="mt-6 w-full rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800" @click="closeSignatureSuccess">確定</button>
          </div>
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <section id="violation-print-area" class="violation-print-area">
        <article
          v-for="record in printableRecords"
          :key="record.id"
          class="violation-print-record"
        >
        <section v-if="record.documentType === 'advisory'" class="advisory-print-document">
          <section
            v-for="(copy, copyIndex) in printCopies"
            :key="copy.key"
            class="advisory-copy"
          >
            <p v-if="copyIndex === 0" class="advisory-event-number">◎事件編號：{{ recordNumber(record) }}</p>
            <table class="advisory-table">
              <colgroup>
                <col class="advisory-label-column" />
                <col span="2" class="advisory-content-column" />
                <col class="advisory-label-column" />
                <col span="2" class="advisory-content-column" />
              </colgroup>
              <tbody>
                <tr>
                  <th colspan="6" class="advisory-title">松山文創園區【場域管理檢查勸導單】<small>（{{ copy.label }}）</small></th>
                </tr>
                <tr>
                  <th>履約單位</th>
                  <td colspan="2">{{ organizationName || '' }}</td>
                  <th>發單日</th>
                  <td>{{ formatDate(record.issuedOn) }}</td>
                  <th>改善期限<br /><span>{{ formatDate(record.improvementDeadline) }}</span></th>
                </tr>
                <tr>
                  <th>事由</th>
                  <td colspan="5" class="advisory-reason">{{ record.reason }}</td>
                </tr>
                <tr>
                  <th>違規事項</th>
                  <td colspan="5" class="advisory-items">
                    <div v-for="item in violationOptions" :key="item" class="advisory-item">
                      <span>{{ record.violationItems?.includes(item) ? '☑' : '□' }}</span>{{ item }}
                    </div>
                    <div class="advisory-item"><span>{{ record.otherViolation ? '☑' : '□' }}</span>其他：{{ record.otherViolation || '' }}</div>
                  </td>
                </tr>
                <tr class="advisory-description-row">
                  <th>執行人員</th>
                  <td>{{ record.issuedBy }}</td>
                  <td colspan="4" class="advisory-description"><strong>說明：</strong>{{ record.description || '' }}</td>
                </tr>
                <tr>
                  <th colspan="3">{{ signatureLabel('reinspectionPerson') }}</th>
                  <th colspan="3">申請/履約單位</th>
                </tr>
                <tr class="advisory-signature-row">
                  <td colspan="3">
                    <img v-if="signatureValue(record, 'reinspectionPerson')" :src="signatureValue(record, 'reinspectionPerson')" data-print-signature :alt="`${signatureLabel('reinspectionPerson')}簽名`" />
                    <span v-else>{{ legacySignerName(record, 'reinspectionPerson') }}</span>
                  </td>
                  <td colspan="3">
                    <img v-if="signatureValue(record, 'representative')" :src="signatureValue(record, 'representative')" data-print-signature alt="申請/履約單位簽名" />
                    <span v-else>{{ legacySignerName(record, 'representative') }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
          <p class="advisory-form-code">1091231 維運管理組製</p>
        </section>

        <template v-else>
          <section
            v-for="(copy, copyIndex) in printCopies"
            :key="copy.key"
            class="contract-print-document"
          >
            <div class="contract-brand">
              <img src="/images/songshan-cultural-park-logo.jpg" alt="松山文創園區" />
            </div>

            <table class="contract-table">
              <colgroup>
                <col class="contract-label-column" />
                <col span="4" class="contract-content-column" />
              </colgroup>
              <tbody>
                <tr>
                  <th colspan="5" class="contract-title">
                    <span class="contract-title-heading">松山文創園區<u>【場域管理檢查紀錄表】</u></span>
                    <span class="contract-number">單號： {{ recordNumber(record) }}</span>
                  </th>
                </tr>
                <tr class="contract-company-row">
                  <th class="contract-label">履約<br />單位</th>
                  <td colspan="4" class="contract-company">{{ organizationName || '' }}</td>
                </tr>
                <tr class="contract-period-row">
                  <th class="contract-label">履約期限</th>
                  <td colspan="4">{{ contractPeriod() }}（合約日期）</td>
                </tr>
                <tr class="contract-main-row">
                  <th class="contract-side">
                    <span class="contract-side-heading">執行事由</span>
                    <span class="contract-side-details">
                      <span class="contract-side-caption">發單人／時間</span>
                      <strong>{{ copy.label }}</strong>
                      <span class="contract-side-issuer">{{ record.issuedBy }}<br />{{ formatDate(record.issuedOn) }}</span>
                    </span>
                  </th>
                  <td colspan="4" class="contract-reason">
                    <div class="contract-rich-content" v-html="sanitizeRichText(record.reason)" />
                  </td>
                </tr>
                <tr class="contract-note-heading-row">
                  <th rowspan="2" class="contract-label contract-note-label">備註<br /><small>（履約單位填寫）</small></th>
                  <td colspan="3" class="contract-note-title">
                    <strong>履約單位陳述意見：</strong><small>（ □無　□有：以下填寫 ）</small>
                  </td>
                  <th class="contract-note-title">申請/履約單位</th>
                </tr>
                <tr class="contract-note-space">
                  <td colspan="3" />
                  <td class="contract-signature-cell">
                    <img v-if="signatureValue(record, 'representative')" :src="signatureValue(record, 'representative')" data-print-signature alt="申請/履約單位簽名" />
                  </td>
                </tr>
                <template v-if="copy.key === 'management'">
                  <tr class="contract-audit-note-row">
                    <th rowspan="3" class="contract-label contract-audit-label">管理單位<br />稽核<br /><small>（營運中心填寫）</small></th>
                    <td colspan="4" class="contract-audit-note"><strong>執行人員備註：</strong></td>
                  </tr>
                  <tr class="contract-audit-headings">
                    <th>管理單位承辦人</th>
                    <th>維運處主管核定</th>
                    <th>業務單位承辦人</th>
                    <th>部門主管決行</th>
                  </tr>
                  <tr class="contract-audit-signatures">
                    <td>
                      <img v-if="signatureValue(record, 'reinspectionPerson')" :src="signatureValue(record, 'reinspectionPerson')" data-print-signature :alt="`${signatureLabel('reinspectionPerson')}簽名`" />
                    </td>
                    <td />
                    <td />
                    <td />
                  </tr>
                </template>
                <tr class="contract-instruction-row">
                  <th class="contract-label">說明<br />事項</th>
                  <td colspan="4" class="contract-instructions">
                    <p>1.　<strong>勤務單份數：</strong>本聯為{{ copy.key === 'management' ? '存根聯，由管理單位保管；收執聯由履約單位保管' : '收執聯，由履約單位保管' }}。</p>
                    <p>2.　<strong>管理單位應辦事項：</strong>履約管理人於履約廠商執勤時限後，予以稽核並記錄執勤結果。</p>
                  </td>
                </tr>
              </tbody>
            </table>
            <p v-if="copy.key === 'contractor'" class="contract-stamp">管理單位核章</p>
            <p class="contract-page-number">{{ copyIndex + 1 }}</p>
          </section>
        </template>
        </article>
      </section>
    </Teleport>
  </div>
</template>

<style>
.violation-modal-enter-active,
.violation-modal-leave-active {
  transition: opacity 180ms ease;
}

.violation-modal-enter-from,
.violation-modal-leave-to {
  opacity: 0;
}

.violation-print-area {
  display: none;
}

.contract-rich-content p {
  margin: 0.5rem 0;
}

.contract-rich-content ul,
.contract-rich-content ol {
  margin: 0.5rem 0;
  padding-left: 1.5rem;
}

.contract-rich-content ul {
  list-style: disc;
}

.contract-rich-content ol {
  list-style: decimal;
}

@media (prefers-reduced-motion: reduce) {
  .violation-modal-enter-active,
  .violation-modal-leave-active {
    transition: none;
  }
}

@media print {
  @page {
    size: A4 portrait;
    margin: 7mm 9mm;
  }

  @page contract-sheet {
    size: A4 portrait;
    margin: 3mm 12.7mm 12.7mm;
  }

  body > * {
    display: none !important;
  }

  body > #violation-print-area,
  #violation-print-area,
  #violation-print-area * {
    visibility: visible !important;
  }

  body > #violation-print-area {
    position: static;
    display: block !important;
    width: 100%;
    margin: 0;
    padding: 0;
    color: #111;
    background: #fff;
    font-family: "Microsoft JhengHei", "Noto Sans TC", sans-serif;
    print-color-adjust: exact;
  }

  .violation-print-record + .violation-print-record {
    break-before: page;
    page-break-before: always;
  }

  .advisory-print-document {
    position: relative;
  }

  .advisory-copy {
    break-inside: avoid;
    margin-bottom: 5mm;
  }

  .advisory-event-number {
    height: 4mm;
    margin: 0 0 1mm;
    text-align: right;
    font-size: 8pt;
  }

  .advisory-copy + .advisory-copy {
    margin-top: 5mm;
  }

  .advisory-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 7.5pt;
    line-height: 1.25;
  }

  .advisory-label-column {
    width: 12%;
  }

  .advisory-content-column {
    width: 19%;
  }

  .advisory-table th,
  .advisory-table td {
    border: 1px solid #111;
    padding: 1mm 1.4mm;
    vertical-align: middle;
  }

  .advisory-table th {
    text-align: center;
    font-weight: 700;
  }

  .advisory-title {
    padding: 2mm !important;
    font-size: 13pt;
    letter-spacing: 0.04em;
  }

  .advisory-title small {
    font-size: 7pt;
    letter-spacing: 0;
  }

  .advisory-reason,
  .advisory-description {
    min-height: 8mm;
    white-space: pre-wrap;
  }

  .advisory-items {
    padding-top: 1.2mm !important;
    padding-bottom: 1.2mm !important;
  }

  .advisory-item {
    margin: 0 0 0.45mm;
  }

  .advisory-item:last-child {
    margin-bottom: 0;
  }

  .advisory-item span {
    display: inline-block;
    width: 3.6mm;
    font-size: 9pt;
  }

  .advisory-description-row {
    height: 14mm;
  }

  .advisory-signature-row td {
    height: 13mm;
    text-align: center;
  }

  .advisory-signature-row td,
  .contract-signature-cell,
  .contract-audit-signatures td {
    padding: 4px !important;
  }

  .advisory-signature-row img,
  .contract-signature-cell img,
  .contract-audit-signatures img {
    display: block;
    width: 100%;
    object-fit: contain;
    object-position: center;
  }

  .advisory-signature-row img {
    height: calc(13mm - 8px - 1px);
  }

  .contract-signature-cell img {
    height: calc(25mm - 8px - 0.75mm);
  }

  .contract-audit-signatures img {
    height: calc(9.9mm - 8px - 0.75mm);
  }

  .advisory-form-code {
    margin: -2mm 0 0;
    color: #444;
    font-size: 7pt;
    text-align: right;
  }

  .contract-print-document {
    position: relative;
    box-sizing: border-box;
    width: 100%;
    max-width: 184.6mm;
    min-height: 276mm;
    margin: 0 auto;
    break-inside: avoid-page;
    page: contract-sheet;
    page-break-inside: avoid;
    font-family: DFKai-SB, BiauKai, "標楷體", serif;
  }

  .contract-print-document + .contract-print-document {
    break-before: page;
    page-break-before: always;
  }

  .contract-brand {
    width: 22.5mm;
    height: 9.25mm;
    margin: 0 0 3mm;
  }

  .contract-brand img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .contract-table {
    width: 100%;
    border: 0.55mm solid #111;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 12pt;
    line-height: 1.5;
  }

  .contract-label-column {
    width: 13%;
  }

  .contract-content-column {
    width: 21.75%;
  }

  .contract-table th,
  .contract-table td {
    border: 0.2mm solid #111;
    padding: 0 1.9mm;
    vertical-align: middle;
  }

  .contract-title {
    height: 17.25mm;
    padding: 0.8mm 1mm 0 !important;
    text-align: center;
  }

  .contract-title-heading {
    display: block;
    font-size: 18pt;
    font-weight: 400;
    letter-spacing: 0.03em;
    line-height: 1.25;
  }

  .contract-title-heading u {
    text-underline-offset: 1.2mm;
    text-decoration-thickness: 0.25mm;
  }

  .contract-number {
    display: block;
    margin-top: 1.5mm;
    font-size: 11pt;
    font-weight: 400;
    letter-spacing: 0;
    line-height: 1.2;
  }

  .contract-label {
    text-align: center;
    font-weight: 700;
  }

  .contract-company-row > * {
    height: 12.3mm;
  }

  .contract-company {
    font-size: 12pt;
  }

  .contract-period-row > * {
    height: 7mm;
    border-top-width: 0.55mm;
  }

  .contract-main-row > * {
    height: 139.5mm;
    border-bottom-width: 0.55mm;
  }

  .contract-side {
    height: 139.5mm;
    padding: 0 !important;
    text-align: center;
  }

  .contract-side-heading {
    display: flex;
    box-sizing: border-box;
    height: 18mm;
    align-items: center;
    justify-content: center;
    border-bottom: 0.2mm solid #111;
    font-size: 12pt;
    font-weight: 700;
  }

  .contract-side-details {
    display: flex;
    box-sizing: border-box;
    height: 121.5mm;
    flex-direction: column;
    align-items: center;
    padding: 13mm 1mm 3mm;
  }

  .contract-side-caption {
    display: block;
    font-size: 8pt;
    line-height: 1.2;
    text-decoration: underline;
  }

  .contract-side strong {
    display: block;
    margin: 10mm auto 5mm;
    color: #f00;
    font-size: 20pt;
    letter-spacing: 3.7mm;
    line-height: 1;
    writing-mode: vertical-rl;
  }

  .contract-side-issuer {
    display: block;
    margin-top: auto;
    font-size: 8pt;
    font-weight: 400;
    line-height: 1.25;
  }

  .contract-reason {
    height: 139.5mm;
    padding: 3.8mm 1.9mm !important;
    vertical-align: top !important;
    white-space: pre-wrap;
  }

  .contract-reason h3 {
    margin: 0 0 2.3mm;
    font-size: 12pt;
    line-height: 1.5;
    text-decoration: underline;
    text-underline-offset: 0.8mm;
  }

  .contract-reason h3:not(:first-child) {
    margin-top: 3mm;
  }

  .contract-reason p {
    margin: 0;
    font-size: 12pt;
    line-height: 1.5;
  }

  .contract-reason > p:first-of-type {
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 0.8mm;
  }

  .contract-reason .contract-rich-content p,
  .contract-reason .contract-rich-content ul,
  .contract-reason .contract-rich-content ol {
    margin: 0 0 2mm;
    font-size: 12pt;
    line-height: 1.5;
  }

  .contract-reason .contract-rich-content ul,
  .contract-reason .contract-rich-content ol {
    padding-left: 6mm;
  }

  .contract-note-label,
  .contract-audit-label {
    line-height: 1.45;
  }

  .contract-note-label small,
  .contract-audit-label small {
    display: block;
    font-size: 7pt;
    white-space: nowrap;
  }

  .contract-note-title {
    height: 5.3mm;
    font-size: 10pt;
    font-weight: 700;
  }

  .contract-note-title small {
    font-size: 8pt;
  }

  .contract-note-space td {
    height: 25mm;
    border-bottom-width: 0.55mm;
  }

  .contract-audit-note {
    height: 14.6mm;
    vertical-align: top !important;
  }

  .contract-audit-headings th {
    height: 5.3mm;
    font-size: 10pt;
    text-align: center;
  }

  .contract-audit-signatures td {
    height: 9.9mm;
    border-bottom-width: 0.55mm;
  }

  .contract-instructions {
    height: 11.7mm;
    padding: 0.8mm 1.9mm !important;
    font-size: 8pt;
    line-height: 1.45;
  }

  .contract-instructions p {
    margin: 0;
  }

  .contract-stamp {
    margin: 10mm 0 0;
    color: #f00;
    text-align: right;
    font-size: 16pt;
    font-weight: 700;
  }

  .contract-page-number {
    position: absolute;
    bottom: 0;
    left: 50%;
    margin: 0;
    transform: translateX(-50%);
    font-family: "Times New Roman", serif;
    font-size: 8pt;
  }
}
</style>
