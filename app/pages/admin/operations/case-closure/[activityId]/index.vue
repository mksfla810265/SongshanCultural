<script setup lang="ts">
definePageMeta({ layout: 'admin' })

type ClosureStatus =
  | 'pending'
  | 'review-handler'
  | 'review-manager'
  | 'completed'

type LegacyClosureStatus =
  | 'applicant-filling'
  | 'review-ops'
  | 'review-accounting'
  | 'review-final'

type CaseClosureDetail = {
  activityId: string
  activityName?: string
  organizationName?: string
  venueName?: string
  activityPeriod?: string
  moveOutEndDate?: string
  closureDueDate?: string
  closureStatus: ClosureStatus | LegacyClosureStatus
  canReopen?: boolean
  reopenUntil?: string | null
  reopenState?: 'not-closed' | 'reopenable' | 'expired'
  actualUsageTime?: unknown
  additionalACTime?: unknown
  extraGarbageBags?: unknown
  violations?: unknown[]
  evaluationNotes?: string
  applicantSignature?: string
  timestamp?: string
  approvalChain?: Array<{
    role: string
    approved: boolean
    approver?: string
    comment?: string
    timestamp?: string
  }>
}

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)

const { data: caseData, status, refresh } = useFetch<CaseClosureDetail>(
  computed(() => `/api/admin/operations/case-closure/${activityId.value}`),
)

const switchingStatus = ref<ClosureStatus | null>(null)

const statusOptions: Array<{ value: ClosureStatus, label: string, icon: string }> = [
  { value: 'pending', label: '待結案', icon: 'LucideClock3' },
  { value: 'review-handler', label: '承辦人員', icon: 'LucideSettings' },
  { value: 'review-manager', label: '管理人', icon: 'LucideCheckCircle2' },
  { value: 'completed', label: '結案', icon: 'LucideBadgeCheck' },
]

const statusLabels = Object.fromEntries(statusOptions.map(item => [item.value, item.label])) as Record<ClosureStatus, string>

const statusColors: Record<ClosureStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-100',
  'review-handler': 'bg-blue-50 text-blue-700 ring-blue-100',
  'review-manager': 'bg-orange-50 text-orange-700 ring-orange-100',
  completed: 'bg-green-50 text-green-700 ring-green-100',
}

const roleLabels: Record<string, string> = {
  operations: '維運',
  accounting: '會計',
  executive: '決行',
}

const summaryItems = computed(() => {
  const item = caseData.value

  return [
    { label: '活動名稱', value: item?.activityName },
    { label: '活動單位', value: item?.organizationName },
    { label: '使用場地', value: item?.venueName },
    { label: '活動期間', value: item?.activityPeriod },
    { label: '撤場迄日', value: item?.moveOutEndDate },
    { label: '結案期限', value: item?.closureDueDate },
  ]
})

const normalizedClosureStatus = computed<ClosureStatus>(() =>
  normalizeClosureStatus(caseData.value?.closureStatus),
)

const reopenHint = computed(() => {
  const item = caseData.value
  if (!item || normalizedClosureStatus.value !== 'completed') {
    return ''
  }

  if (item.canReopen && item.reopenUntil) {
    return `可反結案至 ${formatDate(item.reopenUntil)}`
  }

  return '已超過反結案期限'
})

const closureItems = computed(() => {
  const item = caseData.value

  return [
    { label: '實際使用時間', value: formatValue(item?.actualUsageTime) },
    { label: '加開空調時間', value: formatValue(item?.additionalACTime) },
    { label: '追加垃圾袋', value: formatValue(item?.extraGarbageBags) },
    { label: '違規紀錄', value: formatValue(item?.violations) },
    { label: '評估備註', value: item?.evaluationNotes || '未填寫' },
    { label: '活動單位簽名', value: item?.applicantSignature ? '已簽名' : '未簽名' },
    { label: '填寫時間', value: formatDateTime(item?.timestamp) },
  ]
})

async function switchStatus(nextStatus: ClosureStatus) {
  if (normalizedClosureStatus.value === nextStatus || isStatusDisabled(nextStatus)) {
    return
  }

  switchingStatus.value = nextStatus
  try {
    await $fetch(`/api/admin/operations/case-closure/${activityId.value}/status`, {
      method: 'POST',
      body: { status: nextStatus },
    })
    await refresh()
  } finally {
    switchingStatus.value = null
  }
}

function normalizeClosureStatus(status?: ClosureStatus | LegacyClosureStatus): ClosureStatus {
  switch (status) {
    case 'applicant-filling':
      return 'pending'
    case 'review-ops':
      return 'review-handler'
    case 'review-accounting':
    case 'review-final':
      return 'review-manager'
    case 'pending':
    case 'review-handler':
    case 'review-manager':
    case 'completed':
      return status
    default:
      return 'pending'
  }
}

function isStatusDisabled(nextStatus: ClosureStatus) {
  return switchingStatus.value !== null
    || (normalizedClosureStatus.value === 'completed' && nextStatus !== 'completed' && caseData.value?.canReopen !== true)
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '未填寫'
  }

  if (Array.isArray(value) && value.length === 0) {
    return '未填寫'
  }

  if (typeof value === 'object') {
    return JSON.stringify(value, null, 2)
  }

  return String(value)
}

function formatDateTime(value?: string): string {
  if (!value) {
    return '未填寫'
  }

  return new Date(value).toLocaleString('zh-TW')
}

function formatDate(value?: string): string {
  if (!value) {
    return '未填寫'
  }

  return new Date(value).toLocaleDateString('zh-TW')
}
</script>

<template>
  <div>
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else-if="caseData">
      <div class="mb-6">
        <NuxtLink to="/admin/operations/case-closure" class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
          <LucideArrowLeft class="h-4 w-4" />
          返回結案列表
        </NuxtLink>
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 class="text-2xl font-bold text-gray-900">結案資訊</h1>
            <p class="mt-1 text-sm text-gray-500">檢視活動資料、結案填寫內容與目前審核狀態。</p>
          </div>
          <span
            class="inline-flex w-fit rounded-full px-3 py-1 text-xs font-medium ring-1"
            :class="statusColors[normalizedClosureStatus]"
          >
            {{ statusLabels[normalizedClosureStatus] }}
          </span>
        </div>
      </div>

      <section class="mb-6 rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-lg font-semibold text-gray-900">活動資訊</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div v-for="item in summaryItems" :key="item.label">
            <span class="text-xs text-gray-400">{{ item.label }}</span>
            <p class="mt-1 whitespace-pre-wrap text-sm font-medium text-gray-800">{{ item.value || '未填寫' }}</p>
          </div>
        </div>
      </section>

      <section class="mb-6 rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-lg font-semibold text-gray-900">結案填寫內容</h2>
        <div class="divide-y divide-gray-100">
          <div
            v-for="item in closureItems"
            :key="item.label"
            class="grid gap-2 py-3 sm:grid-cols-[160px_1fr]"
          >
            <span class="text-sm font-medium text-gray-500">{{ item.label }}</span>
            <pre class="whitespace-pre-wrap break-words font-sans text-sm text-gray-800">{{ item.value }}</pre>
          </div>
        </div>
      </section>

      <section class="mb-6 rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-lg font-semibold text-gray-900">狀態切換</h2>
        <p
          v-if="reopenHint"
          class="mb-3 inline-flex rounded-full px-3 py-1 text-xs font-medium ring-1"
          :class="caseData.canReopen ? 'bg-emerald-50 text-emerald-700 ring-emerald-100' : 'bg-gray-50 text-gray-600 ring-gray-200'"
        >
          {{ reopenHint }}
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="option in statusOptions"
            :key="option.value"
            type="button"
            class="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors disabled:opacity-60"
            :class="normalizedClosureStatus === option.value
              ? 'border-teal-700 bg-teal-700 text-white'
              : 'border-gray-200 bg-white text-gray-700 hover:border-teal-200 hover:bg-teal-50'"
            :disabled="isStatusDisabled(option.value)"
            @click="switchStatus(option.value)"
          >
            <LucideLoader2 v-if="switchingStatus === option.value" class="h-4 w-4 animate-spin" />
            <component :is="option.icon" v-else class="h-4 w-4" />
            {{ option.label }}
          </button>
        </div>
      </section>

      <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-lg font-semibold text-gray-900">審核紀錄</h2>
        <div v-if="caseData.approvalChain?.length" class="space-y-3">
          <div
            v-for="step in caseData.approvalChain"
            :key="step.role"
            class="rounded-lg border border-gray-100 bg-gray-50 p-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="font-medium text-gray-900">{{ roleLabels[step.role] || step.role }}</p>
              <span
                class="rounded-full px-2.5 py-1 text-xs font-medium"
                :class="step.approved ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'"
              >
                {{ step.approved ? '已核准' : '未核准' }}
              </span>
            </div>
            <p class="mt-2 text-sm text-gray-500">
              {{ step.approver || '尚無審核人' }} · {{ formatDateTime(step.timestamp) }}
            </p>
            <p v-if="step.comment" class="mt-2 whitespace-pre-wrap text-sm text-gray-700">{{ step.comment }}</p>
          </div>
        </div>
        <p v-else class="text-sm text-gray-400">尚無審核紀錄。</p>
      </section>
    </template>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideFileQuestion class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">找不到這筆結案資料。</p>
    </div>
  </div>
</template>
