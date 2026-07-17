<script setup lang="ts">
import FormDateInput from '~/components/form/FormDateInput.vue'
import UnitSignatureSet from '~/components/form/UnitSignatureSet.vue'

type ViolationSignatureKey = 'reinspectionPerson' | 'representative' | 'operationsInitialReviewer' | 'operationsFinalReviewer'
type ViolationSignatures = Record<ViolationSignatureKey, string>
type ViolationSignatureSaved = Record<ViolationSignatureKey, boolean>
type ViolationSignatureSavedAt = Record<ViolationSignatureKey, string | null>

interface ActivitySummary {
  activityName?: string | null
  organizationName?: string | null
  basicInfo?: {
    activityName?: string | null
    organizationName?: string | null
  } | null
}

interface ViolationRecord {
  id: number | string
  advisoryNumber: string
  contractNumber: string | null
  issuedOn: string
  improvementDeadline: string
  reason: string
  violationItems: string[]
  otherViolation: string | null
  issuedBy: string
  description: string | null
  reinspectionPerson: string | null
  representative: string | null
  operationsInitialReviewer: string | null
  operationsFinalReviewer: string | null
  signatures?: Partial<ViolationSignatures> | null
  signatureSaved?: Partial<ViolationSignatureSaved> | null
  signatureSavedAt?: Partial<ViolationSignatureSavedAt> | null
  contractIssuedOn: string | null
  contractIssuedBy: string | null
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
  basePath: '/admin/operations' | '/admin/venue-ops' | '/apply'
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
]
const signatureKeys: ViolationSignatureKey[] = [
  'reinspectionPerson',
  'representative',
  'operationsInitialReviewer',
  'operationsFinalReviewer',
]
const signatureUnits = [
  { key: 'reinspectionPerson', label: '複查人員' },
  { key: 'representative', label: '履約單位代表人' },
  { key: 'operationsInitialReviewer', label: '維運管理組 初核' },
  { key: 'operationsFinalReviewer', label: '維運管理組 複核' },
]

const activityEndpoint = computed(() => props.activityApiPath || `/api/admin/venue-ops/activities/${props.activityId}`)
const recordsEndpoint = computed(() => props.recordsApiPath || `${activityEndpoint.value}/violation`)
const backRoute = computed(() => ({
  path: `${props.basePath}/${props.activityId}`,
  query: props.date ? { date: props.date } : undefined,
}))

const {
  data: activity,
  refresh: refreshActivity,
} = useFetch<ActivitySummary>(activityEndpoint)
const {
  data: records,
  error: recordsError,
  refresh: refreshRecords,
} = useFetch<ViolationRecord[]>(recordsEndpoint, {
  default: () => [],
  transform: normalizeRecords,
})

const allRecords = computed(() => records.value ?? [])
const activityName = computed(() => activity.value?.activityName || activity.value?.basicInfo?.activityName || null)
const organizationName = computed(() => activity.value?.organizationName || activity.value?.basicInfo?.organizationName || null)
const loadError = computed(() => recordsError.value)
const hasRecords = computed(() => allRecords.value.length > 0)
const totalPenaltyAmount = computed(() => allRecords.value.reduce(
  (total, record) => total + Number(record.penaltyAmount ?? 0),
  0,
))

const expandedRecordId = ref<string | null>(null)
const isCreateModalOpen = ref(false)
const submitting = ref(false)
const submitError = ref('')
const form = reactive({
  issuedOn: '',
  improvementDeadline: '',
  reason: defaultReason,
  violationItems: [] as string[],
  includeOther: false,
  otherViolation: '',
  issuedBy: '',
  description: '',
})

const hasSelectedViolation = computed(() => (
  form.violationItems.length > 0
  || (form.includeOther && Boolean(form.otherViolation.trim()))
))
const canSubmit = computed(() => Boolean(
  form.issuedOn
  && form.improvementDeadline
  && form.improvementDeadline >= form.issuedOn
  && form.reason.trim()
  && form.issuedBy.trim()
  && hasSelectedViolation.value,
))

const pendingSignature = ref<PendingSignature | null>(null)
const savingSignature = ref<string | null>(null)
const signatureError = ref('')
const signatureSuccess = ref<PendingSignature | null>(null)
const signatureDrafts = reactive<Record<string, ViolationSignatures>>({})

const contractModalRecord = ref<ViolationRecord | null>(null)
const contractSubmitting = ref(false)
const contractSubmitError = ref('')
const contractForm = reactive({
  contractIssuedOn: '',
  contractIssuedBy: '',
  penaltyAmount: null as number | null,
})
const canSubmitContract = computed(() => Boolean(
  contractForm.contractIssuedOn
  && contractForm.contractIssuedBy.trim()
  && Number(contractForm.penaltyAmount) > 0,
))

const printSelection = ref<PrintSelection | null>(null)
const printableRecords = computed(() => {
  if (!printSelection.value) return []
  if (printSelection.value.scope === 'all') return allRecords.value

  return allRecords.value.filter(record => recordId(record) === printSelection.value?.recordId)
})

function recordId(record: ViolationRecord) {
  return String(record.id)
}

function advisoryNumber(record: ViolationRecord) {
  return record.advisoryNumber || '-'
}

function contractNumber(record: ViolationRecord) {
  return record.contractNumber || '-'
}

function blankSignatures(): ViolationSignatures {
  return {
    reinspectionPerson: '',
    representative: '',
    operationsInitialReviewer: '',
    operationsFinalReviewer: '',
  }
}

function blankSignatureSaved(): ViolationSignatureSaved {
  return {
    reinspectionPerson: false,
    representative: false,
    operationsInitialReviewer: false,
    operationsFinalReviewer: false,
  }
}

function blankSignatureSavedAt(): ViolationSignatureSavedAt {
  return {
    reinspectionPerson: null,
    representative: null,
    operationsInitialReviewer: null,
    operationsFinalReviewer: null,
  }
}

function normalizeSignatures(value?: Partial<ViolationSignatures> | null): ViolationSignatures {
  return {
    ...blankSignatures(),
    ...(value ?? {}),
  }
}

function normalizeSignatureSaved(value?: Partial<ViolationSignatureSaved> | null): ViolationSignatureSaved {
  return {
    ...blankSignatureSaved(),
    ...(value ?? {}),
  }
}

function normalizeSignatureSavedAt(value?: Partial<ViolationSignatureSavedAt> | null): ViolationSignatureSavedAt {
  return {
    ...blankSignatureSavedAt(),
    ...(value ?? {}),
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
    if (!signatureDrafts[id]) {
      signatureDrafts[id] = recordSignatures(record)
    }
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
  form.issuedOn = selectedDateValue()
  form.improvementDeadline = ''
  form.reason = defaultReason
  form.violationItems = []
  form.includeOther = false
  form.otherViolation = ''
  form.issuedBy = ''
  form.description = ''
  submitError.value = ''
  signatureError.value = ''
}

function openCreateModal() {
  if (props.readOnly) return
  resetForm()
  isCreateModalOpen.value = true
}

function closeCreateModal() {
  if (submitting.value) return
  isCreateModalOpen.value = false
  resetForm()
}

function toggleRecord(id: string) {
  expandedRecordId.value = expandedRecordId.value === id ? null : id
}

function responseMessage(cause: unknown, fallback: string) {
  const failure = cause as any
  const validationErrors = failure?.data?.errors
  const firstValidationError = validationErrors && Object.values(validationErrors).flat()[0]

  return String(firstValidationError || failure?.data?.message || failure?.message || fallback)
}

async function submitRecord() {
  if (!canSubmit.value) {
    submitError.value = '請完整填寫發單日、改善期限、事由、違規事項及執行人員'
    return
  }

  submitting.value = true
  submitError.value = ''

  try {
    const created = await $fetch<ViolationRecord>(recordsEndpoint.value, {
      method: 'POST',
      body: {
        issuedOn: form.issuedOn,
        improvementDeadline: form.improvementDeadline,
        reason: form.reason.trim(),
        violationItems: form.violationItems,
        otherViolation: form.includeOther ? form.otherViolation.trim() : null,
        issuedBy: form.issuedBy.trim(),
        description: form.description.trim() || null,
      },
    })

    records.value = [normalizeRecord(created), ...allRecords.value]
    expandedRecordId.value = recordId(created)
    isCreateModalOpen.value = false
    resetForm()
  }
  catch (cause) {
    submitError.value = responseMessage(cause, '新增場域管理檢查紀錄失敗')
  }
  finally {
    submitting.value = false
  }
}

function requestRecordSignatureSave(record: ViolationRecord, key: string) {
  if (props.readOnly) return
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
  if (!pending) return

  const savingKey = `${pending.recordId}:${pending.key}`
  savingSignature.value = savingKey
  signatureError.value = ''

  try {
    const record = allRecords.value.find(item => recordId(item) === pending.recordId)
    const signature = record ? signatureDraft(record)[pending.key] : ''
    if (!record || !signature) return

    const updated = await $fetch<ViolationRecord>(`${recordsEndpoint.value}/${pending.recordId}/signature`, {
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

function openContractModal(record: ViolationRecord) {
  if (props.readOnly) return
  contractModalRecord.value = record
  contractForm.contractIssuedOn = selectedDateValue()
  contractForm.contractIssuedBy = ''
  contractForm.penaltyAmount = null
  contractSubmitError.value = ''
}

function closeContractModal() {
  if (contractSubmitting.value) return
  contractModalRecord.value = null
  contractSubmitError.value = ''
}

async function submitContract() {
  const record = contractModalRecord.value
  if (!record || !canSubmitContract.value) {
    contractSubmitError.value = '請完整填寫履約單發單日、開立人員及罰則金額'
    return
  }

  contractSubmitting.value = true
  contractSubmitError.value = ''

  try {
    const updated = await $fetch<ViolationRecord>(`${recordsEndpoint.value}/${recordId(record)}/contract`, {
      method: 'POST',
      body: {
        contractIssuedOn: contractForm.contractIssuedOn,
        contractIssuedBy: contractForm.contractIssuedBy.trim(),
        penaltyAmount: Number(contractForm.penaltyAmount),
      },
    })

    records.value = allRecords.value.map(item => recordId(item) === recordId(updated) ? normalizeRecord(updated) : item)
    expandedRecordId.value = recordId(updated)
    contractModalRecord.value = null
    contractSubmitError.value = ''
  }
  catch (cause) {
    contractSubmitError.value = responseMessage(cause, '開立履約單失敗')
  }
  finally {
    contractSubmitting.value = false
  }
}

function hasContract(record: ViolationRecord) {
  return record.penaltyAmount !== null
}

function violationLines(record: ViolationRecord) {
  const lines = [...(record.violationItems ?? [])]
  if (record.otherViolation) lines.push(`其他：${record.otherViolation}`)
  return lines
}

function recordSummary(record: ViolationRecord) {
  return violationLines(record)[0] || record.reason
}

function signatureValue(record: ViolationRecord, key: ViolationSignatureKey) {
  return recordSignatures(record)[key]
}

function legacySignerName(record: ViolationRecord, key: ViolationSignatureKey) {
  return record[key] || ''
}

function formatDate(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function formatCurrency(value: number | null) {
  return new Intl.NumberFormat('zh-TW', {
    style: 'currency',
    currency: 'TWD',
    maximumFractionDigits: 0,
  }).format(Number(value ?? 0))
}

async function retryLoad() {
  await Promise.all([refreshActivity(), refreshRecords()])
}

async function printRecord(record: ViolationRecord) {
  printSelection.value = { scope: 'single', recordId: recordId(record) }
  await nextTick()
  window.print()
}

async function printAll() {
  if (!hasRecords.value) return
  printSelection.value = { scope: 'all' }
  await nextTick()
  window.print()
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
            :disabled="!hasRecords"
            class="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            @click="printAll"
          >
            <LucidePrinter class="h-4 w-4" />
            列印全部
          </button>
          <button
            v-if="!props.readOnly && props.basePath !== '/apply'"
            type="button"
            class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-teal-800"
            @click="openCreateModal"
          >
            <LucidePlus class="h-4 w-4" />
            新增勸導單
          </button>
        </div>
      </div>

      <div v-if="loadError" class="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        <p>違規事項載入失敗，請稍後再試。</p>
        <button type="button" class="mt-3 font-medium underline" @click="retryLoad">重新載入</button>
      </div>

      <section v-else class="overflow-hidden rounded-2xl border border-teal-200 bg-white shadow-sm">
        <div class="flex flex-col gap-4 border-b border-teal-100 bg-teal-50/70 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex items-start gap-3">
            <div class="rounded-xl bg-teal-100 p-2.5 text-teal-700">
              <LucideClipboardCheck class="h-5 w-5" />
            </div>
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-lg font-bold text-gray-900">檢查事件</h2>
                <span class="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-teal-700 ring-1 ring-teal-200">
                  {{ allRecords.length }} 筆
                </span>
              </div>
              <p class="mt-1 text-sm text-gray-600">
                {{ props.readOnly ? '顯示目前已開立的勸導單與履約單，可展開檢視或列印。' : '每個事件包含勸導單，未改善或二次舉發時可在同一筆紀錄補開履約單。' }}
              </p>
            </div>
          </div>

          <div v-if="totalPenaltyAmount > 0" class="rounded-xl border border-red-200 bg-white px-4 py-3 text-right shadow-sm">
            <p class="text-xs font-medium text-gray-500">履約單罰則金額合計</p>
            <p class="mt-0.5 text-xl font-bold text-red-700">{{ formatCurrency(totalPenaltyAmount) }}</p>
          </div>
        </div>

        <div v-if="hasRecords" class="space-y-3 p-4 sm:p-5">
          <article
            v-for="record in allRecords"
            :key="record.id"
            class="overflow-hidden rounded-xl border border-gray-200 bg-white"
          >
            <button
              type="button"
              class="flex w-full items-start justify-between gap-4 p-4 text-left hover:bg-gray-50"
              :aria-expanded="expandedRecordId === recordId(record)"
              :aria-controls="`violation-record-${record.id}`"
              @click="toggleRecord(recordId(record))"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs font-semibold text-gray-500">勸導單號 {{ advisoryNumber(record) }}</span>
                  <span class="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">勸導單</span>
                  <span
                    v-if="hasContract(record)"
                    class="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700"
                  >
                    履約單 · {{ formatCurrency(record.penaltyAmount) }}
                  </span>
                  <span v-else class="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">待改善</span>
                  <span
                    class="rounded-full px-2 py-0.5 text-xs font-medium"
                    :class="signatureSavedCount(record) === signatureKeys.length ? 'bg-green-50 text-green-700' : 'bg-blue-50 text-blue-700'"
                  >
                    簽名 {{ signatureSavedCount(record) }}/{{ signatureKeys.length }}
                  </span>
                </div>
                <p class="mt-2 line-clamp-2 font-semibold text-gray-900">{{ recordSummary(record) }}</p>
                <p class="mt-1 text-xs text-gray-500">
                  發單日 {{ formatDate(record.issuedOn) }} · 改善期限 {{ formatDate(record.improvementDeadline) }} · {{ record.issuedBy }} 執行
                </p>
              </div>
              <LucideChevronDown
                class="mt-0.5 h-5 w-5 shrink-0 text-gray-400 transition-transform duration-300 motion-reduce:transition-none"
                :class="{ 'rotate-180': expandedRecordId === recordId(record) }"
              />
            </button>

            <div
              :id="`violation-record-${record.id}`"
              class="grid transition-[grid-template-rows] duration-300 ease-in-out motion-reduce:transition-none"
              :class="expandedRecordId === recordId(record) ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
            >
              <div class="min-h-0 overflow-hidden">
                <div class="space-y-5 border-t border-gray-100 p-5">
                  <section class="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                    <div class="mb-4 flex items-center gap-2">
                      <LucideMessageSquareWarning class="h-5 w-5 text-amber-700" />
                      <h3 class="font-bold text-gray-900">場域管理檢查勸導單</h3>
                    </div>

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

                    <section class="mt-4 space-y-3">
                      <h4 class="text-sm font-semibold text-gray-900">複查與簽核人員</h4>
                      <p class="text-xs text-gray-500">
                        {{ props.readOnly ? '' : '紀錄建立後由四方依序簽名；每份簽名需個別儲存，儲存後不可清除或重簽。' }}
                      </p>
                      <UnitSignatureSet
                        :model-value="signatureDraft(record)"
                        :units="signatureUnits"
                        :disabled="props.readOnly"
                        :saved-signatures="recordSignatureSaved(record)"
                        :saved-at="recordSignatureSavedAt(record)"
                        :saving-key="signatureSavingKey(recordId(record))"
                        @update:model-value="updateRecordSignatures(record, $event)"
                        @save-signature="requestRecordSignatureSave(record, $event)"
                      />
                    </section>
                  </section>

                  <section v-if="hasContract(record)" class="rounded-xl border border-red-200 bg-red-50/50 p-4">
                    <div class="mb-3 flex items-center gap-2">
                      <LucideFileWarning class="h-5 w-5 text-red-700" />
                      <h3 class="font-bold text-gray-900">履約單</h3>
                    </div>
                    <dl class="grid gap-4 text-sm sm:grid-cols-4">
                      <div>
                        <dt class="text-gray-500">履約單號</dt>
                        <dd class="mt-1 font-medium text-gray-900">{{ contractNumber(record) }}</dd>
                      </div>
                      <div>
                        <dt class="text-gray-500">發單日</dt>
                        <dd class="mt-1 font-medium text-gray-900">{{ formatDate(record.contractIssuedOn) }}</dd>
                      </div>
                      <div>
                        <dt class="text-gray-500">開立人員</dt>
                        <dd class="mt-1 font-medium text-gray-900">{{ record.contractIssuedBy || '—' }}</dd>
                      </div>
                      <div>
                        <dt class="text-gray-500">罰則金額</dt>
                        <dd class="mt-1 text-lg font-bold text-red-700">{{ formatCurrency(record.penaltyAmount) }}</dd>
                      </div>
                    </dl>
                  </section>

                  <section v-else-if="!props.readOnly" class="flex flex-col gap-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 class="font-semibold text-gray-900">尚未開立履約單</h3>
                      <p class="mt-1 text-sm text-gray-500">若逾期未改善或二次舉發，可在此事件內補開履約單。</p>
                    </div>
                    <button
                      type="button"
                      class="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
                      @click="openContractModal(record)"
                    >
                      <LucidePlus class="h-4 w-4" />
                      補開履約單
                    </button>
                  </section>

                  <div class="flex justify-end">
                    <button
                      type="button"
                      class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                      @click="printRecord(record)"
                    >
                      <LucidePrinter class="h-4 w-4" />
                      列印此事件
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </article>
        </div>

        <div v-else class="p-10 text-center">
          <LucideClipboardList class="mx-auto h-10 w-10 text-gray-300" />
          <p class="mt-3 text-sm font-medium text-gray-700">當前沒有記錄</p>
          <p class="mt-1 text-sm text-gray-500">
            {{ props.readOnly ? '目前尚未開立勸導單或履約單。' : '新增後會以事件為單位顯示勸導及履約處理。' }}
          </p>
        </div>
      </section>
    </div>

    <Teleport to="body">
      <Transition name="violation-modal">
        <div
          v-if="!props.readOnly && isCreateModalOpen"
          class="violation-modal fixed inset-0 z-50 flex items-center justify-center bg-gray-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="violation-modal-title"
          @click.self="closeCreateModal"
        >
          <form class="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl" @submit.prevent="submitRecord">
            <div class="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-gray-100 bg-white p-6">
              <div>
                <h2 id="violation-modal-title" class="text-xl font-bold text-gray-900">新增場域管理檢查勸導單</h2>
                <p class="mt-1 text-sm text-gray-500">依 Word 表單填寫；履約單可在事件建立後視改善結果補開。</p>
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

              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label for="violation-issued-on" class="mb-1.5 block text-sm font-medium text-gray-700">發單日</label>
                  <FormDateInput
                    id="violation-issued-on"
                    v-model="form.issuedOn"
                    required
                    class="w-full"
                  />
                </div>
                <div>
                  <label for="violation-deadline" class="mb-1.5 block text-sm font-medium text-gray-700">改善期限</label>
                  <FormDateInput
                    id="violation-deadline"
                    v-model="form.improvementDeadline"
                    :min="form.issuedOn"
                    required
                    class="w-full"
                  />
                </div>
              </div>

              <div>
                <label for="violation-reason" class="mb-1.5 block text-sm font-medium text-gray-700">事由</label>
                <textarea
                  id="violation-reason"
                  v-model="form.reason"
                  rows="4"
                  maxlength="5000"
                  required
                  class="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-sm leading-6 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <fieldset>
                <legend class="text-sm font-medium text-gray-700">違規事項</legend>
                <p class="mt-1 text-xs text-gray-500">可複選，項目內容已依 Word 更新。</p>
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
                      <input
                        v-model="form.includeOther"
                        type="checkbox"
                        class="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-500"
                      />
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
                  <label for="violation-issued-by" class="mb-1.5 block text-sm font-medium text-gray-700">執行人員</label>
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
                <div class="sm:col-span-2">
                  <label for="violation-description" class="mb-1.5 block text-sm font-medium text-gray-700">說明</label>
                  <textarea
                    id="violation-description"
                    v-model="form.description"
                    rows="3"
                    maxlength="5000"
                    placeholder="可填寫現況、改善方式或補充說明"
                    class="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>

              <p v-if="submitError" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ submitError }}</p>
            </div>

            <div class="sticky bottom-0 flex flex-col-reverse gap-3 border-t border-gray-100 bg-white p-6 sm:flex-row sm:justify-end">
              <button type="button" :disabled="submitting" class="rounded-lg px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50" @click="closeCreateModal">取消</button>
              <button type="submit" :disabled="!canSubmit || submitting" class="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">
                <LucideLoader2 v-if="submitting" class="h-4 w-4 animate-spin" />
                建立勸導單
              </button>
            </div>
          </form>
        </div>
      </Transition>

      <Transition name="violation-modal">
        <div
          v-if="!props.readOnly && contractModalRecord"
          class="violation-modal fixed inset-0 z-50 flex items-center justify-center bg-gray-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="contract-modal-title"
          @click.self="closeContractModal"
        >
          <form class="w-full max-w-xl rounded-2xl bg-white shadow-2xl" @submit.prevent="submitContract">
            <div class="flex items-start justify-between gap-4 border-b border-gray-100 p-6">
              <div>
                <h2 id="contract-modal-title" class="text-xl font-bold text-gray-900">補開履約單</h2>
                <p class="mt-1 text-sm text-gray-500">勸導單號 {{ advisoryNumber(contractModalRecord) }}</p>
              </div>
              <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600" @click="closeContractModal">
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="space-y-5 p-6">
              <div>
                <label for="contract-issued-on" class="mb-1.5 block text-sm font-medium text-gray-700">發單日</label>
                <FormDateInput id="contract-issued-on" v-model="contractForm.contractIssuedOn" required class="w-full" />
              </div>
              <div>
                <label for="contract-issued-by" class="mb-1.5 block text-sm font-medium text-gray-700">開立人員</label>
                <input id="contract-issued-by" v-model="contractForm.contractIssuedBy" type="text" maxlength="255" required placeholder="請輸入開立人員姓名" class="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500" />
              </div>
              <div>
                <label for="contract-penalty" class="mb-1.5 block text-sm font-medium text-gray-700">罰則金額（新臺幣）</label>
                <div class="relative">
                  <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-gray-500">NT$</span>
                  <input id="contract-penalty" v-model.number="contractForm.penaltyAmount" type="number" min="1" max="999999999999" step="1" required placeholder="0" class="w-full rounded-lg border border-gray-300 py-2.5 pl-12 pr-3 text-sm focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500" />
                </div>
              </div>
              <p v-if="contractSubmitError" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ contractSubmitError }}</p>
            </div>

            <div class="flex flex-col-reverse gap-3 border-t border-gray-100 p-6 sm:flex-row sm:justify-end">
              <button type="button" :disabled="contractSubmitting" class="rounded-lg px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50" @click="closeContractModal">取消</button>
              <button type="submit" :disabled="!canSubmitContract || contractSubmitting" class="inline-flex items-center justify-center gap-2 rounded-lg bg-red-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50">
                <LucideLoader2 v-if="contractSubmitting" class="h-4 w-4 animate-spin" />
                開立履約單
              </button>
            </div>
          </form>
        </div>
      </Transition>

      <Transition name="violation-modal">
        <div
          v-if="!props.readOnly && pendingSignature"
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
          v-if="!props.readOnly && signatureSuccess"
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

    <section id="violation-print-area" class="violation-print-area">
      <article
        v-for="record in printableRecords"
        :key="record.id"
        class="violation-print-event"
      >
        <section
          v-for="(copy, copyIndex) in printCopies"
          :key="copy.key"
          class="inspection-copy"
        >
          <p v-if="copyIndex === 0" class="inspection-event-number">◎單號：{{ advisoryNumber(record) }}</p>
          <table class="inspection-table">
            <tbody>
              <tr>
                <th colspan="6" class="inspection-title">松山文創園區【場域管理檢查勸導單】<small>（{{ copy.label }}）</small></th>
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
                <td colspan="5" class="inspection-reason">{{ record.reason }}</td>
              </tr>
              <tr>
                <th>違規事項</th>
                <td colspan="5" class="inspection-items">
                  <div v-for="item in violationOptions" :key="item" class="inspection-item">
                    <span>{{ record.violationItems?.includes(item) ? '☑' : '□' }}</span>{{ item }}
                  </div>
                  <div class="inspection-item"><span>{{ record.otherViolation ? '☑' : '□' }}</span>其他：{{ record.otherViolation || '' }}</div>
                </td>
              </tr>
              <tr>
                <th>執行人員</th>
                <td>{{ record.issuedBy }}</td>
                <th>說明：</th>
                <td colspan="3" class="inspection-description">{{ record.description || '' }}</td>
              </tr>
              <tr>
                <th>複查人員</th>
                <th colspan="2">履約單位代表人</th>
                <th>維運管理組 初核</th>
                <th colspan="2">維運管理組 複核</th>
              </tr>
              <tr class="inspection-signature-row">
                <td>
                  <img v-if="signatureValue(record, 'reinspectionPerson')" :src="signatureValue(record, 'reinspectionPerson')" alt="複查人員簽名" />
                  <span v-else>{{ legacySignerName(record, 'reinspectionPerson') }}</span>
                </td>
                <td colspan="2">
                  <img v-if="signatureValue(record, 'representative')" :src="signatureValue(record, 'representative')" alt="履約單位代表人簽名" />
                  <span v-else>{{ legacySignerName(record, 'representative') }}</span>
                </td>
                <td>
                  <img v-if="signatureValue(record, 'operationsInitialReviewer')" :src="signatureValue(record, 'operationsInitialReviewer')" alt="維運管理組初核簽名" />
                  <span v-else>{{ legacySignerName(record, 'operationsInitialReviewer') }}</span>
                </td>
                <td colspan="2">
                  <img v-if="signatureValue(record, 'operationsFinalReviewer')" :src="signatureValue(record, 'operationsFinalReviewer')" alt="維運管理組複核簽名" />
                  <span v-else>{{ legacySignerName(record, 'operationsFinalReviewer') }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section v-if="hasContract(record)" class="contract-print-page">
          <section
            v-for="(copy, copyIndex) in printCopies"
            :key="`contract-${copy.key}`"
            class="inspection-copy"
          >
            <p v-if="copyIndex === 0" class="inspection-event-number">◎單號：{{ contractNumber(record) }}</p>
            <table class="inspection-table">
              <tbody>
                <tr>
                  <th colspan="6" class="inspection-title">松山文創園區【場域管理檢查履約單】<small>（{{ copy.label }}）</small></th>
                </tr>
                <tr>
                  <th>履約單位</th>
                  <td colspan="2">{{ organizationName || '' }}</td>
                  <th>發單日</th>
                  <td>{{ formatDate(record.contractIssuedOn) }}</td>
                  <th>罰則金額<br /><span>{{ formatCurrency(record.penaltyAmount) }}</span></th>
                </tr>
                <tr>
                  <th>事由</th>
                  <td colspan="5" class="inspection-reason">{{ record.reason }}</td>
                </tr>
                <tr>
                  <th>違規事項</th>
                  <td colspan="5" class="inspection-items">
                    <div v-for="item in violationOptions" :key="item" class="inspection-item">
                      <span>{{ record.violationItems?.includes(item) ? '☑' : '□' }}</span>{{ item }}
                    </div>
                    <div class="inspection-item"><span>{{ record.otherViolation ? '☑' : '□' }}</span>其他：{{ record.otherViolation || '' }}</div>
                  </td>
                </tr>
                <tr>
                  <th>執行人員</th>
                  <td>{{ record.contractIssuedBy || '' }}</td>
                  <th>說明：</th>
                  <td colspan="3" class="inspection-description">{{ record.description || '' }}</td>
                </tr>
                <tr>
                  <th>複查人員</th>
                  <th colspan="2">履約單位代表人</th>
                  <th>維運管理組 初核</th>
                  <th colspan="2">維運管理組 複核</th>
                </tr>
                <tr class="inspection-signature-row">
                  <td>
                    <img v-if="signatureValue(record, 'reinspectionPerson')" :src="signatureValue(record, 'reinspectionPerson')" alt="複查人員簽名" />
                    <span v-else>{{ legacySignerName(record, 'reinspectionPerson') }}</span>
                  </td>
                  <td colspan="2">
                    <img v-if="signatureValue(record, 'representative')" :src="signatureValue(record, 'representative')" alt="履約單位代表人簽名" />
                    <span v-else>{{ legacySignerName(record, 'representative') }}</span>
                  </td>
                  <td>
                    <img v-if="signatureValue(record, 'operationsInitialReviewer')" :src="signatureValue(record, 'operationsInitialReviewer')" alt="維運管理組初核簽名" />
                    <span v-else>{{ legacySignerName(record, 'operationsInitialReviewer') }}</span>
                  </td>
                  <td colspan="2">
                    <img v-if="signatureValue(record, 'operationsFinalReviewer')" :src="signatureValue(record, 'operationsFinalReviewer')" alt="維運管理組複核簽名" />
                    <span v-else>{{ legacySignerName(record, 'operationsFinalReviewer') }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        </section>
      </article>
    </section>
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

  body * {
    visibility: hidden !important;
  }

  #violation-print-area,
  #violation-print-area * {
    visibility: visible !important;
  }

  #violation-print-area {
    position: absolute;
    inset: 0 auto auto 0;
    display: block !important;
    width: 100%;
    color: #111;
    background: #fff;
    font-family: "Microsoft JhengHei", "Noto Sans TC", sans-serif;
    print-color-adjust: exact;
  }

  .violation-print-event {
    break-after: page;
  }

  .violation-print-event:last-child {
    break-after: auto;
  }

  .inspection-copy {
    break-inside: avoid;
    margin-bottom: 5mm;
  }

  .inspection-event-number {
    margin: 0 0 1mm;
    font-size: 8pt;
  }

  .inspection-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 7.5pt;
    line-height: 1.25;
  }

  .inspection-table th,
  .inspection-table td {
    border: 1px solid #111;
    padding: 1mm 1.4mm;
    vertical-align: middle;
  }

  .inspection-table th {
    width: 12%;
    text-align: center;
    font-weight: 700;
  }

  .inspection-title {
    padding: 2mm !important;
    font-size: 13pt;
    letter-spacing: 0.04em;
  }

  .inspection-title small {
    font-size: 7pt;
    letter-spacing: 0;
  }

  .inspection-reason,
  .inspection-description {
    min-height: 8mm;
    white-space: pre-wrap;
  }

  .inspection-items {
    padding-top: 1.2mm !important;
    padding-bottom: 1.2mm !important;
  }

  .inspection-item {
    margin: 0 0 0.45mm;
  }

  .inspection-item:last-child {
    margin-bottom: 0;
  }

  .inspection-item span {
    display: inline-block;
    width: 3.6mm;
    font-size: 9pt;
  }

  .inspection-signature-row td {
    height: 13mm;
    text-align: center;
  }

  .inspection-signature-row img {
    display: block;
    width: 100%;
    height: 11mm;
    object-fit: contain;
  }

  .contract-print-page {
    break-before: page;
  }
}
</style>
