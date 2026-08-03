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

type SummaryTone = 'success' | 'warning' | 'danger' | 'neutral'

type CaseSummaryField = {
  label: string
  value: string
}

type CaseSummaryItem = {
  id: string
  title: string
  status: string
  tone: SummaryTone
  occurredAt?: string | null
  fields: CaseSummaryField[]
}

type CaseSummarySection = {
  key: string
  label: string
  count: number
  items: CaseSummaryItem[]
}

type ClosureHistoryItem = {
  id: string
  action: 'started' | 'submitted' | 'returned' | 'completed' | 'reopened' | string
  label: string
  description?: string | null
  fromStatus?: ClosureStatus | null
  toStatus?: ClosureStatus | null
  actorName?: string | null
  actorRole?: string | null
  note?: string | null
  occurredAt?: string | null
}

type CaseClosureDetail = {
  activityId: string
  activityName?: string
  organizationName?: string
  venueName?: string
  activityPeriod?: string
  moveOutEndDate?: string
  closureDueDate?: string
  closureStatus: ClosureStatus | LegacyClosureStatus
  caseSummary?: CaseSummarySection[]
  closureHistory?: ClosureHistoryItem[]
}

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)

const { data: caseData, status } = useFetch<CaseClosureDetail>(
  computed(() => `/api/admin/operations/case-closure/${activityId.value}`),
)

const statusLabels: Record<ClosureStatus, string> = {
  pending: '待結案',
  'review-handler': '承辦人員',
  'review-manager': '管理人',
  completed: '結案',
}

const statusColors: Record<ClosureStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-100',
  'review-handler': 'bg-blue-50 text-blue-700 ring-blue-100',
  'review-manager': 'bg-orange-50 text-orange-700 ring-orange-100',
  completed: 'bg-green-50 text-green-700 ring-green-100',
}

const sectionIcons: Record<string, string> = {
  handover: 'LucideClipboardCheck',
  power: 'LucideZap',
  safety: 'LucideShieldCheck',
  equipment: 'LucidePackage',
  charges: 'LucideReceipt',
  violations: 'LucideFileWarning',
  anomalies: 'LucideMessageSquareWarning',
  meetings: 'LucideMessageSquare',
}

const toneClasses: Record<SummaryTone, string> = {
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  warning: 'bg-amber-50 text-amber-700 ring-amber-100',
  danger: 'bg-red-50 text-red-700 ring-red-100',
  neutral: 'bg-gray-100 text-gray-600 ring-gray-200',
}

const historyIconClasses: Record<string, string> = {
  started: 'bg-teal-100 text-teal-700',
  submitted: 'bg-blue-100 text-blue-700',
  returned: 'bg-amber-100 text-amber-700',
  completed: 'bg-emerald-100 text-emerald-700',
  reopened: 'bg-violet-100 text-violet-700',
}

const actorRoleLabels: Record<string, string> = {
  operations_staff: '承辦人員',
  operations_manager: '管理人',
  operations: '維運人員',
  admin: '總管理員',
  super_admin: '系統管理員',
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

function formatDateTime(value?: string | null): string {
  if (!value) {
    return '未填寫'
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value.replaceAll('-', '/')
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

function displayFieldValue(value: string): string {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)
    ? formatDateTime(value)
    : value
}

function historyIcon(action: string) {
  return {
    started: 'LucideFlag',
    submitted: 'LucideSend',
    returned: 'LucideUndo2',
    completed: 'LucideBadgeCheck',
    reopened: 'LucideRotateCcw',
  }[action] || 'LucideCircle'
}

function historyDescription(history: ClosureHistoryItem): string {
  if (history.description) {
    return history.description
  }

  return {
    started: '案件進入結案作業流程。',
    submitted: '承辦人員已完成彙整，送交管理人審核。',
    returned: '管理人將案件退回承辦人員處理。',
    completed: '案件已完成審核並正式結案。',
    reopened: '已解除結案，案件回到管理人階段。',
  }[history.action] || '結案作業狀態已更新。'
}

function historyStatusLabel(status?: ClosureStatus | null): string {
  return status ? statusLabels[status] || status : '未設定'
}

function actorText(history: ClosureHistoryItem): string {
  const role = history.actorRole ? actorRoleLabels[history.actorRole] || history.actorRole : ''
  return [history.actorName, role].filter(Boolean).join('｜') || '未記錄操作人員'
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
            <p class="mt-1 text-sm text-gray-500">檢視活動資料、案件總整理與完整結案歷程。</p>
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
        <div class="mb-4">
          <h2 class="text-lg font-semibold text-gray-900">案件結案總整理</h2>
          <p class="mt-1 text-sm text-gray-500">點選各項目可展開查看此申請案的完整紀錄。</p>
        </div>

        <div class="space-y-3">
          <details
            v-for="section in caseData.caseSummary || []"
            :key="section.key"
            class="group overflow-hidden rounded-xl border border-gray-200 bg-white open:border-teal-200"
          >
            <summary class="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 hover:bg-gray-50">
              <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <component :is="sectionIcons[section.key] || 'LucideFiles'" class="h-4 w-4" />
              </span>
              <span class="min-w-0 flex-1 font-medium text-gray-900">{{ section.label }}</span>
              <span class="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-gray-100 px-1.5 text-xs font-semibold tabular-nums text-gray-600">
                {{ section.count }}
              </span>
              <LucideChevronDown class="h-4 w-4 shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
            </summary>

            <div class="border-t border-gray-100 bg-gray-50/70 p-4">
              <div v-if="section.items.length" class="grid gap-3 xl:grid-cols-2">
                <article
                  v-for="item in section.items"
                  :key="`${section.key}-${item.id}`"
                  class="rounded-lg border border-gray-200 bg-white p-4"
                >
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 class="font-semibold text-gray-900">{{ item.title }}</h3>
                      <p v-if="item.occurredAt" class="mt-1 text-xs text-gray-400">
                        {{ formatDateTime(item.occurredAt) }}
                      </p>
                    </div>
                    <span
                      class="rounded-full px-2.5 py-1 text-xs font-medium ring-1"
                      :class="toneClasses[item.tone]"
                    >
                      {{ item.status }}
                    </span>
                  </div>

                  <dl v-if="item.fields.length" class="mt-4 space-y-2 border-t border-gray-100 pt-3">
                    <div
                      v-for="field in item.fields"
                      :key="`${item.id}-${field.label}`"
                      class="grid gap-1 text-sm sm:grid-cols-[110px_1fr]"
                    >
                      <dt class="text-gray-400">{{ field.label }}</dt>
                      <dd class="whitespace-pre-wrap break-words text-gray-700">{{ displayFieldValue(field.value) }}</dd>
                    </div>
                  </dl>
                </article>
              </div>
              <div v-else class="py-6 text-center text-sm text-gray-400">
                此申請案目前沒有{{ section.label }}。
              </div>
            </div>
          </details>
        </div>
      </section>

      <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <div class="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold text-gray-900">結案紀錄時間軸</h2>
            <p class="mt-1 text-sm text-gray-500">完整保留每次狀態變更、操作人員、時間與處理說明。</p>
          </div>
          <span
            v-if="caseData.closureHistory?.length"
            class="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600"
          >
            共 {{ caseData.closureHistory.length }} 筆
          </span>
        </div>

        <ol v-if="caseData.closureHistory?.length" class="relative space-y-0">
          <li
            v-for="(history, index) in caseData.closureHistory"
            :key="history.id"
            class="relative grid grid-cols-[44px_minmax(0,1fr)] gap-4 pb-7 last:pb-0"
          >
            <div
              v-if="index < caseData.closureHistory.length - 1"
              class="absolute bottom-0 left-[21px] top-11 w-px bg-gray-200"
            />
            <span
              class="relative z-10 flex h-11 w-11 items-center justify-center rounded-full ring-4 ring-white"
              :class="historyIconClasses[history.action] || 'bg-gray-100 text-gray-600'"
            >
              <component :is="historyIcon(history.action)" class="h-5 w-5" />
            </span>
            <article
              class="min-w-0 rounded-xl border bg-white p-4 shadow-sm"
              :class="index === caseData.closureHistory.length - 1 ? 'border-teal-200 ring-1 ring-teal-50' : 'border-gray-200'"
            >
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <p class="font-semibold text-gray-900">{{ history.label }}</p>
                    <span
                      v-if="index === caseData.closureHistory.length - 1"
                      class="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700"
                    >
                      最新
                    </span>
                  </div>
                  <p class="mt-1 text-sm leading-6 text-gray-600">{{ historyDescription(history) }}</p>
                </div>
                <span class="shrink-0 text-xs font-medium text-gray-400">步驟 {{ index + 1 }}</span>
              </div>

              <div
                v-if="history.fromStatus || history.toStatus"
                class="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-sm"
              >
                <span class="mr-1 text-xs font-medium text-gray-400">狀態</span>
                <span
                  v-if="history.fromStatus"
                  class="rounded-full px-2.5 py-1 text-xs font-medium ring-1"
                  :class="statusColors[history.fromStatus]"
                >
                  {{ historyStatusLabel(history.fromStatus) }}
                </span>
                <span v-else class="text-xs text-gray-400">建立</span>
                <LucideArrowRight class="h-4 w-4 text-gray-300" />
                <span
                  v-if="history.toStatus"
                  class="rounded-full px-2.5 py-1 text-xs font-medium ring-1"
                  :class="statusColors[history.toStatus]"
                >
                  {{ historyStatusLabel(history.toStatus) }}
                </span>
                <span v-else class="text-xs text-gray-400">{{ historyStatusLabel(history.toStatus) }}</span>
              </div>

              <div v-if="history.note" class="mt-4 rounded-lg border border-amber-100 bg-amber-50/70 px-3 py-2.5">
                <p class="text-xs font-medium text-amber-700">處理說明</p>
                <p class="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-gray-700">{{ history.note }}</p>
              </div>

              <div class="mt-4 flex flex-col gap-2 border-t border-gray-100 pt-3 text-xs text-gray-500 sm:flex-row sm:items-center sm:justify-between">
                <span class="inline-flex items-center gap-1.5">
                  <LucideUserRound class="h-3.5 w-3.5 text-gray-400" />
                  {{ actorText(history) }}
                </span>
                <time class="inline-flex items-center gap-1.5 tabular-nums" :datetime="history.occurredAt || undefined">
                  <LucideClock3 class="h-3.5 w-3.5 text-gray-400" />
                  {{ formatDateTime(history.occurredAt) }}
                </time>
              </div>
            </article>
          </li>
        </ol>
        <div v-else class="rounded-lg border-2 border-dashed border-gray-200 px-4 py-10 text-center">
          <LucideHistory class="mx-auto h-8 w-8 text-gray-300" />
          <p class="mt-3 text-sm text-gray-500">尚無結案操作紀錄。</p>
        </div>
      </section>
    </template>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideFileQuestion class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">找不到這筆結案資料。</p>
    </div>
  </div>
</template>
