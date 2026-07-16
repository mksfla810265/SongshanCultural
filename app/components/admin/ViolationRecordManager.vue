<script setup lang="ts">
type DocumentType = 'advisory' | 'contract'
type ModalStep = 'type' | 'form'

interface ActivitySummary {
  activityName?: string | null
  organizationName?: string | null
}

interface ViolationRecord {
  id: number | string
  applicationId: number | string
  documentType: DocumentType
  violationTime: string
  reason: string
  issuedBy: string
  penaltyAmount: number | null
  applicantSignature: string | null
  createdAt: string | null
  updatedAt: string | null
}

interface PrintSelection {
  scope: 'single' | 'all'
  recordId?: string
}

const props = defineProps<{
  activityId: string
  basePath: '/admin/operations' | '/admin/venue-ops'
  date?: string
}>()

const activityEndpoint = computed(() => `/api/admin/venue-ops/activities/${props.activityId}`)
const recordsEndpoint = computed(() => `${activityEndpoint.value}/violation`)
const backRoute = computed(() => ({
  path: `${props.basePath}/${props.activityId}`,
  query: props.date ? { date: props.date } : undefined,
}))

const {
  data: activity,
  status: activityStatus,
  error: activityError,
  refresh: refreshActivity,
} = useFetch<ActivitySummary>(activityEndpoint)
const {
  data: records,
  status: recordsStatus,
  error: recordsError,
  refresh: refreshRecords,
} = useFetch<ViolationRecord[]>(recordsEndpoint, { default: () => [] })

const allRecords = computed(() => records.value ?? [])
const isLoading = computed(() => activityStatus.value === 'pending' || recordsStatus.value === 'pending')
const loadError = computed(() => activityError.value || recordsError.value)
const advisoryRecords = computed(() => allRecords.value.filter(record => record.documentType === 'advisory'))
const contractRecords = computed(() => allRecords.value.filter(record => record.documentType === 'contract'))
const totalPenaltyAmount = computed(() => contractRecords.value.reduce(
  (total, record) => total + Number(record.penaltyAmount ?? 0),
  0,
))
const hasRecords = computed(() => allRecords.value.length > 0)
const sections = computed(() => [
  {
    type: 'advisory' as const,
    title: '勸導單',
    description: '提醒活動單位注意與改善，不包含罰則。',
    emptyText: '目前沒有勸導單。',
    records: advisoryRecords.value,
  },
  {
    type: 'contract' as const,
    title: '履約單',
    description: '記錄活動單位違反的履約事項與罰則金額。',
    emptyText: '目前沒有履約單。',
    records: contractRecords.value,
  },
])

const expandedRecordIds = reactive<Record<DocumentType, string | null>>({
  advisory: null,
  contract: null,
})

const predefinedReasons = [
  '爬梯未配戴安全帽',
  '車輛未依保全指揮停放',
  '堆置垃圾於公共區域',
  '未完成點交先卸貨',
  '逃生通道堆放雜物',
  '活動期間遮蔽消防箱',
  '切割木作未加防護',
  '未申請即使用發電機',
  '申請二次開門',
  '離場未通知關門',
  '傾倒廢水',
  '工作人員吸菸或喝酒',
]

const isModalOpen = ref(false)
const modalStep = ref<ModalStep>('type')
const submitting = ref(false)
const submitError = ref('')
const form = reactive({
  documentType: null as DocumentType | null,
  violationTime: '',
  selectedReason: '',
  customReason: '',
  issuedBy: '',
  penaltyAmount: null as number | null,
})

const resolvedReason = computed(() => (
  form.selectedReason === '__custom__' ? form.customReason.trim() : form.selectedReason
))
const selectedTypeLabel = computed(() => form.documentType === 'contract' ? '履約單' : '勸導單')
const canSubmit = computed(() => Boolean(
  form.documentType
  && form.violationTime
  && resolvedReason.value
  && form.issuedBy.trim()
  && (form.documentType === 'advisory' || Number(form.penaltyAmount) > 0),
))

const printSelection = ref<PrintSelection | null>(null)
const printableRecords = computed(() => {
  if (!printSelection.value) return []
  if (printSelection.value.scope === 'all') return allRecords.value

  return allRecords.value.filter(record => recordId(record) === printSelection.value?.recordId)
})
const printableAdvisories = computed(() => printableRecords.value.filter(record => record.documentType === 'advisory'))
const printableContracts = computed(() => printableRecords.value.filter(record => record.documentType === 'contract'))
const printableSections = computed(() => [
  { type: 'advisory' as const, title: '勸導單', records: printableAdvisories.value },
  { type: 'contract' as const, title: '履約單', records: printableContracts.value },
])
const printablePenaltyTotal = computed(() => printableContracts.value.reduce(
  (total, record) => total + Number(record.penaltyAmount ?? 0),
  0,
))

function recordId(record: ViolationRecord) {
  return String(record.id)
}

function localDateTimeValue() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  const time = local.toISOString().slice(11, 16)
  const date = props.date && /^\d{4}-\d{2}-\d{2}$/.test(props.date)
    ? props.date
    : local.toISOString().slice(0, 10)

  return `${date}T${time}`
}

function resetForm() {
  form.documentType = null
  form.violationTime = localDateTimeValue()
  form.selectedReason = ''
  form.customReason = ''
  form.issuedBy = ''
  form.penaltyAmount = null
  submitError.value = ''
}

function openCreateModal() {
  resetForm()
  modalStep.value = 'type'
  isModalOpen.value = true
}

function closeCreateModal() {
  if (submitting.value) return
  isModalOpen.value = false
  resetForm()
}

function selectDocumentType(type: DocumentType) {
  form.documentType = type
  if (type === 'advisory') form.penaltyAmount = null
  modalStep.value = 'form'
  submitError.value = ''
}

function returnToTypeSelection() {
  if (submitting.value) return
  modalStep.value = 'type'
  submitError.value = ''
}

function toggleRecord(type: DocumentType, id: string) {
  expandedRecordIds[type] = expandedRecordIds[type] === id ? null : id
}

function responseMessage(cause: unknown, fallback: string) {
  const failure = cause as any
  const validationErrors = failure?.data?.errors
  const firstValidationError = validationErrors && Object.values(validationErrors).flat()[0]

  return String(firstValidationError || failure?.data?.message || failure?.message || fallback)
}

async function submitRecord() {
  if (!canSubmit.value || !form.documentType) {
    submitError.value = form.documentType === 'contract'
      ? '請完整填寫違規時間、違規事項、開立人員及罰則金額'
      : '請完整填寫勸導時間、注意事項及開立人員'
    return
  }

  submitting.value = true
  submitError.value = ''

  try {
    const created = await $fetch<ViolationRecord>(recordsEndpoint.value, {
      method: 'POST',
      body: {
        documentType: form.documentType,
        violationTime: form.violationTime,
        reason: resolvedReason.value,
        issuedBy: form.issuedBy.trim(),
        penaltyAmount: form.documentType === 'contract' ? Number(form.penaltyAmount) : null,
      },
    })

    records.value = [created, ...allRecords.value]
    expandedRecordIds[created.documentType] = recordId(created)
    isModalOpen.value = false
    resetForm()
  }
  catch (cause) {
    submitError.value = responseMessage(cause, `開立${selectedTypeLabel.value}失敗`)
  }
  finally {
    submitting.value = false
  }
}

function formatDateTime(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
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
            返回活動詳情
          </NuxtLink>
          <h1 class="text-2xl font-bold text-gray-900">違規紀錄</h1>
          <p v-if="activity" class="mt-1 text-sm text-gray-500">
            {{ activity.activityName || '未命名活動' }}
            <template v-if="activity.organizationName"> · {{ activity.organizationName }}</template>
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
            type="button"
            class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-teal-800"
            @click="openCreateModal"
          >
            <LucidePlus class="h-4 w-4" />
            新增違規紀錄
          </button>
        </div>
      </div>

      <div v-if="isLoading" class="flex justify-center py-16">
        <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
      </div>

      <div v-else-if="loadError" class="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        <p>違規紀錄載入失敗，請稍後再試。</p>
        <button type="button" class="mt-3 font-medium underline" @click="retryLoad">重新載入</button>
      </div>

      <div v-else class="space-y-6">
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

            <div v-if="section.type === 'contract'" class="rounded-xl border border-red-200 bg-white px-4 py-3 text-right shadow-sm">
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
                :aria-controls="`${section.type}-record-${record.id}`"
                @click="toggleRecord(section.type, recordId(record))"
              >
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <p class="line-clamp-1 font-semibold text-gray-900">{{ record.reason }}</p>
                    <span v-if="section.type === 'contract'" class="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
                      {{ formatCurrency(record.penaltyAmount) }}
                    </span>
                  </div>
                  <p class="mt-1 text-xs text-gray-500">
                    {{ formatDateTime(record.violationTime) }} · {{ record.issuedBy }} 開立
                  </p>
                </div>
                <LucideChevronDown
                  class="mt-0.5 h-5 w-5 shrink-0 text-gray-400 transition-transform duration-300 motion-reduce:transition-none"
                  :class="{ 'rotate-180': expandedRecordIds[section.type] === recordId(record) }"
                />
              </button>

              <div
                :id="`${section.type}-record-${record.id}`"
                class="grid transition-[grid-template-rows] duration-300 ease-in-out motion-reduce:transition-none"
                :class="expandedRecordIds[section.type] === recordId(record) ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
              >
                <div class="min-h-0 overflow-hidden">
                  <div class="border-t border-gray-100 p-5">
                    <dl class="grid gap-4 text-sm sm:grid-cols-2">
                      <div>
                        <dt class="text-gray-500">{{ section.type === 'contract' ? '違規時間' : '勸導時間' }}</dt>
                        <dd class="mt-1 font-medium text-gray-900">{{ formatDateTime(record.violationTime) }}</dd>
                      </div>
                      <div>
                        <dt class="text-gray-500">開立人員</dt>
                        <dd class="mt-1 font-medium text-gray-900">{{ record.issuedBy }}</dd>
                      </div>
                      <div v-if="section.type === 'contract'">
                        <dt class="text-gray-500">罰則金額</dt>
                        <dd class="mt-1 text-lg font-bold text-red-700">{{ formatCurrency(record.penaltyAmount) }}</dd>
                      </div>
                      <div class="sm:col-span-2">
                        <dt class="text-gray-500">{{ section.type === 'contract' ? '違反事項' : '注意事項' }}</dt>
                        <dd class="mt-1 whitespace-pre-wrap leading-6 text-gray-900">{{ record.reason }}</dd>
                      </div>
                      <div v-if="record.applicantSignature" class="sm:col-span-2">
                        <dt class="text-gray-500">活動單位簽名</dt>
                        <dd class="mt-2">
                          <img :src="record.applicantSignature" alt="活動單位簽名" class="max-h-32 rounded-lg border border-gray-200 bg-white p-2" />
                        </dd>
                      </div>
                    </dl>
                    <div class="mt-5 flex justify-end">
                      <button
                        type="button"
                        class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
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
          <div v-else class="p-8 text-center text-sm text-gray-500">{{ section.emptyText }}</div>
        </section>
      </div>
    </div>

    <Teleport to="body">
      <Transition name="violation-modal">
        <div
          v-if="isModalOpen"
          class="violation-modal fixed inset-0 z-50 flex items-center justify-center bg-gray-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="violation-modal-title"
          @click.self="closeCreateModal"
        >
          <div class="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <template v-if="modalStep === 'type'">
              <div class="border-b border-gray-100 p-6">
                <div class="flex items-start justify-between gap-4">
                  <div>
                    <h2 id="violation-modal-title" class="text-xl font-bold text-gray-900">選擇單據類型</h2>
                    <p class="mt-1 text-sm text-gray-500">請先選擇要建立勸導單或履約單。</p>
                  </div>
                  <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600" @click="closeCreateModal">
                    <LucideX class="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div class="grid gap-4 p-6 sm:grid-cols-2">
                <button
                  type="button"
                  class="group rounded-2xl border-2 border-amber-200 p-5 text-left transition hover:border-amber-400 hover:bg-amber-50"
                  @click="selectDocumentType('advisory')"
                >
                  <div class="inline-flex rounded-xl bg-amber-100 p-3 text-amber-700">
                    <LucideMessageSquareWarning class="h-6 w-6" />
                  </div>
                  <h3 class="mt-4 text-lg font-bold text-gray-900">勸導單</h3>
                  <p class="mt-2 text-sm leading-6 text-gray-600">提醒活動單位注意事項並要求改善，不會產生罰則金額。</p>
                  <span class="mt-4 inline-flex items-center gap-1 text-sm font-medium text-amber-700">
                    建立勸導單 <LucideArrowRight class="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </button>

                <button
                  type="button"
                  class="group rounded-2xl border-2 border-red-200 p-5 text-left transition hover:border-red-400 hover:bg-red-50"
                  @click="selectDocumentType('contract')"
                >
                  <div class="inline-flex rounded-xl bg-red-100 p-3 text-red-700">
                    <LucideFileWarning class="h-6 w-6" />
                  </div>
                  <h3 class="mt-4 text-lg font-bold text-gray-900">履約單</h3>
                  <p class="mt-2 text-sm leading-6 text-gray-600">記錄活動單位違反的履約事項，並填寫對應的罰則金額。</p>
                  <span class="mt-4 inline-flex items-center gap-1 text-sm font-medium text-red-700">
                    建立履約單 <LucideArrowRight class="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </button>
              </div>
            </template>

            <form v-else @submit.prevent="submitRecord">
              <div class="border-b border-gray-100 p-6">
                <div class="flex items-start justify-between gap-4">
                  <div>
                    <button
                      type="button"
                      class="mb-2 inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-700"
                      @click="returnToTypeSelection"
                    >
                      <LucideArrowLeft class="h-4 w-4" />
                      重新選擇單據類型
                    </button>
                    <h2 id="violation-modal-title" class="text-xl font-bold text-gray-900">新增{{ selectedTypeLabel }}</h2>
                    <p class="mt-1 text-sm text-gray-500">
                      {{ form.documentType === 'contract' ? '記錄違反事項與罰則金額。' : '告知活動單位應注意及改善的事項。' }}
                    </p>
                  </div>
                  <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600" @click="closeCreateModal">
                    <LucideX class="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div class="space-y-5 p-6">
                <div>
                  <label for="violation-time" class="mb-1.5 block text-sm font-medium text-gray-700">
                    {{ form.documentType === 'contract' ? '違規時間' : '勸導時間' }}
                  </label>
                  <input
                    id="violation-time"
                    v-model="form.violationTime"
                    type="datetime-local"
                    required
                    class="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label for="violation-reason" class="mb-1.5 block text-sm font-medium text-gray-700">
                    {{ form.documentType === 'contract' ? '違反事項' : '注意事項' }}
                  </label>
                  <select
                    id="violation-reason"
                    v-model="form.selectedReason"
                    required
                    class="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  >
                    <option value="" disabled>請選擇事項</option>
                    <option v-for="reason in predefinedReasons" :key="reason" :value="reason">{{ reason }}</option>
                    <option value="__custom__">其他（自行填寫）</option>
                  </select>
                  <textarea
                    v-if="form.selectedReason === '__custom__'"
                    v-model="form.customReason"
                    rows="4"
                    maxlength="5000"
                    required
                    placeholder="請輸入內容⋯⋯"
                    class="mt-3 w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label for="violation-issued-by" class="mb-1.5 block text-sm font-medium text-gray-700">開立人員</label>
                  <input
                    id="violation-issued-by"
                    v-model="form.issuedBy"
                    type="text"
                    maxlength="255"
                    required
                    placeholder="請輸入開立人員姓名"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                <div v-if="form.documentType === 'contract'">
                  <label for="violation-penalty" class="mb-1.5 block text-sm font-medium text-gray-700">罰則金額（新臺幣）</label>
                  <div class="relative">
                    <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-gray-500">NT$</span>
                    <input
                      id="violation-penalty"
                      v-model.number="form.penaltyAmount"
                      type="number"
                      min="1"
                      max="999999999999"
                      step="1"
                      required
                      placeholder="0"
                      class="w-full rounded-lg border border-gray-300 py-2.5 pl-12 pr-3 text-sm focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"
                    />
                  </div>
                </div>

                <p v-if="submitError" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ submitError }}</p>
              </div>

              <div class="flex flex-col-reverse gap-3 border-t border-gray-100 p-6 sm:flex-row sm:justify-between">
                <button
                  type="button"
                  :disabled="submitting"
                  class="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  @click="returnToTypeSelection"
                >
                  上一步：重選類型
                </button>
                <div class="flex flex-col-reverse gap-3 sm:flex-row">
                  <button
                    type="button"
                    :disabled="submitting"
                    class="rounded-lg px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                    @click="closeCreateModal"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    :disabled="!canSubmit || submitting"
                    class="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <LucideLoader2 v-if="submitting" class="h-4 w-4 animate-spin" />
                    開立{{ selectedTypeLabel }}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </Transition>
    </Teleport>

    <section id="violation-print-area" class="violation-print-area">
      <header class="mb-8 border-b-2 border-gray-900 pb-4 text-center">
        <h1 class="text-2xl font-bold">松山文創園區場務管理系統</h1>
        <p class="mt-2 text-xl font-semibold">違規紀錄</p>
        <p class="mt-3 text-sm">
          {{ activity?.activityName || '未命名活動' }}
          <template v-if="activity?.organizationName"> · {{ activity.organizationName }}</template>
        </p>
      </header>

      <section v-for="section in printableSections" :key="section.type" v-show="section.records.length" class="mb-8">
        <div class="mb-4 flex items-end justify-between border-b border-gray-400 pb-2">
          <h2 class="text-lg font-bold">{{ section.title }}</h2>
          <p v-if="section.type === 'contract'" class="font-bold">
            罰則金額合計：{{ formatCurrency(printablePenaltyTotal) }}
          </p>
        </div>
        <article
          v-for="record in section.records"
          :key="record.id"
          class="violation-print-record mb-6 border border-gray-400 p-5"
        >
          <dl class="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt class="font-semibold">{{ section.type === 'contract' ? '違規時間' : '勸導時間' }}</dt>
              <dd>{{ formatDateTime(record.violationTime) }}</dd>
            </div>
            <div><dt class="font-semibold">開立人員</dt><dd>{{ record.issuedBy }}</dd></div>
            <div v-if="section.type === 'contract'">
              <dt class="font-semibold">罰則金額</dt>
              <dd class="text-base font-bold">{{ formatCurrency(record.penaltyAmount) }}</dd>
            </div>
            <div class="col-span-2">
              <dt class="font-semibold">{{ section.type === 'contract' ? '違反事項' : '注意事項' }}</dt>
              <dd class="mt-1 whitespace-pre-wrap">{{ record.reason }}</dd>
            </div>
            <div v-if="record.applicantSignature" class="col-span-2">
              <dt class="font-semibold">活動單位簽名</dt>
              <dd class="mt-2"><img :src="record.applicantSignature" alt="活動單位簽名" class="max-h-28" /></dd>
            </div>
          </dl>
        </article>
      </section>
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
    size: A4;
    margin: 14mm;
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
    top: 0;
    left: 0;
    display: block !important;
    width: 100%;
    color: #111827;
    background: white;
    print-color-adjust: exact;
  }

  .violation-print-record {
    break-inside: avoid;
  }
}
</style>
