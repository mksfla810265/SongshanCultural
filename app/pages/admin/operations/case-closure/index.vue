<script setup lang="ts">
import dayjs from 'dayjs'
import { getVenueNames } from '~~/shared/constants/venues'
import type { Role } from '~~/shared/types'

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

interface ContactInfo {
  name?: string
  phone?: string
  email?: string
}

interface StaffUser {
  id: string
  name?: string
  role?: Role
}

interface ActivityAssignment {
  assignee?: StaffUser | null
  assignedAt?: string
}

interface CaseClosureActivity {
  id: string
  activityName?: string
  organizationName?: string
  venueIds?: string[]
  venueName?: string
  moveInStartDate?: string
  moveInEndDate?: string
  activityStartDate?: string
  activityEndDate?: string
  moveOutStartDate?: string
  moveOutEndDate?: string
  primaryContact?: ContactInfo | null
  closureDueDate?: string
  closureStatus?: ClosureStatus | LegacyClosureStatus
  allowedClosureTransitions?: ClosureStatus[]
  canReopen?: boolean
  reopenUntil?: string | null
  reopenState?: 'not-closed' | 'reopenable' | 'expired'
  approvalChain?: Array<{ role?: string, approved?: boolean }>
  assignment?: ActivityAssignment | null
  assignments?: ActivityAssignment[]
}

const statusFilter = ref<'all' | ClosureStatus>('all')
const authStore = useAuthStore()
const userRoles = computed(() => authStore.roles)
const currentUserId = computed(() => authStore.userId)
const canViewAllActivities = computed(() =>
  userRoles.value.includes('admin') || userRoles.value.includes('operations_manager'),
)

const { data: activities, status, error, refresh } = useFetch<CaseClosureActivity[]>('/api/admin/operations/case-closure', {
  query: computed(() => statusFilter.value === 'all' ? {} : { status: statusFilter.value }),
  watch: [statusFilter],
  default: () => [],
})

const filterOptions: Array<{ value: 'all' | Exclude<ClosureStatus, 'pending'>, label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'review-handler', label: '承辦人員' },
  { value: 'review-manager', label: '管理人' },
  { value: 'completed', label: '結案' },
]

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

const approvalStatusMap: Record<string, ClosureStatus> = {
  operations: 'review-handler',
  ops: 'review-handler',
  accounting: 'review-manager',
  executive: 'review-manager',
  final: 'review-manager',
}

const visibleActivities = computed(() => {
  if (canViewAllActivities.value) return activities.value || []

  return (activities.value || []).filter((activity) => {
    const assigneeIds = [
      activity.assignment?.assignee?.id,
      ...(activity.assignments || []).map(assignment => assignment.assignee?.id),
    ].filter(Boolean)

    return assigneeIds.includes(currentUserId.value || '')
  })
})

const normalizedActivities = computed<CaseClosureActivity[]>(() =>
  visibleActivities.value.map(activity => ({
    ...activity,
    id: String(activity.id || ''),
    closureStatus: normalizeClosureStatus(activity),
  })),
)

function normalizeClosureStatus(activity: CaseClosureActivity): ClosureStatus {
  switch (activity.closureStatus) {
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
      return activity.closureStatus
  }

  const approvalChain = Array.isArray(activity.approvalChain) ? activity.approvalChain : []
  if (approvalChain.length === 0) {
    return 'pending'
  }

  const firstPending = approvalChain.find(item => item?.approved !== true)
  if (!firstPending) {
    return 'completed'
  }

  return approvalStatusMap[firstPending.role || ''] ?? 'pending'
}

function venueText(activity: CaseClosureActivity) {
  const names = getVenueNames(activity.venueIds || [])
  if (names.length) return names.join('、')
  return activity.venueName || '-'
}

function formatDate(value?: string) {
  if (!value) return '-'
  return dayjs(value).format('YYYY/MM/DD')
}

function formatDateRange(start?: string, end?: string) {
  if (!start && !end) return '-'
  if (start && end && start !== end) return `${formatDate(start)} - ${formatDate(end)}`
  return formatDate(start || end)
}

function contactText(contact?: ContactInfo | null) {
  if (!contact) return '-'
  return [contact.name, contact.phone, contact.email].filter(Boolean).join(' / ') || '-'
}

interface ClosureTransitionAction {
  value: ClosureStatus
  label: string
  description: string
  icon: string
}

const notificationStore = useNotificationStore()
const selectedActivity = ref<CaseClosureActivity | null>(null)
const selectedTransition = ref<ClosureStatus | null>(null)
const transitionNote = ref('')
const switchingStatus = ref(false)
const transitionError = ref('')

function transitionActions(activity: CaseClosureActivity): ClosureTransitionAction[] {
  const currentStatus = normalizeClosureStatus(activity)

  return (activity.allowedClosureTransitions || []).map((value) => {
    if (value === 'review-handler') {
      return {
        value,
        label: '退回承辦人',
        description: '將案件退回承辦人員繼續處理。',
        icon: 'LucideUndo2',
      }
    }

    if (value === 'completed') {
      return {
        value,
        label: '結案',
        description: '確認本案流程完成並正式結案。',
        icon: 'LucideBadgeCheck',
      }
    }

    if (currentStatus === 'completed') {
      return {
        value,
        label: '解除結案',
        description: '解除結案後，案件將回到管理人處理。',
        icon: 'LucideRotateCcw',
      }
    }

    return {
      value,
      label: '送呈管理人',
      description: '將案件送交管理人審核。',
      icon: 'LucideSend',
    }
  })
}

const selectedActions = computed(() =>
  selectedActivity.value ? transitionActions(selectedActivity.value) : [],
)
const selectedAction = computed(() =>
  selectedActions.value.find(action => action.value === selectedTransition.value),
)

function openStatusModal(activity: CaseClosureActivity) {
  const actions = transitionActions(activity)
  if (actions.length === 0) return

  selectedActivity.value = activity
  selectedTransition.value = actions.length === 1 ? actions[0]?.value ?? null : null
  transitionNote.value = ''
  transitionError.value = ''
}

function closeStatusModal() {
  if (switchingStatus.value) return

  selectedActivity.value = null
  selectedTransition.value = null
  transitionNote.value = ''
  transitionError.value = ''
}

async function submitStatusTransition() {
  const activity = selectedActivity.value
  const action = selectedAction.value
  if (!activity || !action || switchingStatus.value) return

  switchingStatus.value = true
  transitionError.value = ''

  try {
    await $fetch(`/api/admin/operations/case-closure/${activity.id}/status`, {
      method: 'POST',
      body: {
        status: action.value,
        note: transitionNote.value.trim() || undefined,
      },
    })
    await refresh()
    notificationStore.add('success', '狀態已更新', `案件已${action.label}。`, 3000)
    selectedActivity.value = null
    selectedTransition.value = null
    transitionNote.value = ''
  } catch (error: any) {
    transitionError.value = error?.data?.message || '狀態更新失敗，請稍後再試。'
  } finally {
    switchingStatus.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold text-gray-900">結案作業</h1>
      <p class="mt-1 text-sm text-gray-500">顯示活動單位的活動資料，尚未填妥結案資料時狀態為待結案。</p>
    </div>

    <div class="flex flex-wrap gap-2">
      <button
        v-for="option in filterOptions"
        :key="option.value"
        type="button"
        class="rounded-full px-3 py-1.5 text-sm font-medium transition-colors"
        :class="statusFilter === option.value ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'"
        @click="statusFilter = option.value"
      >
        {{ option.label }}
      </button>
    </div>

    <p v-if="error" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      讀取結案活動資料失敗。
    </p>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="normalizedActivities.length" class="space-y-4">
      <div
        v-for="(activity, index) in normalizedActivities"
        :key="activity.id"
        class="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm"
      >
        <div class="border-b border-gray-100 px-5 py-4">
          <div class="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                  #{{ index + 1 }}
                </span>
                <span
                  class="inline-flex rounded-full px-3 py-1 text-xs font-medium ring-1"
                  :class="statusColors[activity.closureStatus || 'pending']"
                >
                  {{ statusLabels[activity.closureStatus || 'pending'] }}
                </span>
              </div>
              <h2 class="mt-3 text-lg font-semibold text-gray-900">
                {{ activity.activityName || '未命名活動' }}
              </h2>
              <p class="mt-1 text-sm text-gray-500">
                {{ activity.organizationName || '未填寫活動單位' }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <NuxtLink
                :to="`/admin/operations/case-closure/${activity.id}`"
                class="inline-flex w-fit items-center gap-2 rounded-md border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
              >
                <LucideFileCheck class="h-4 w-4" />
                查看結案
              </NuxtLink>
              <button
                v-if="transitionActions(activity).length"
                type="button"
                class="inline-flex w-fit items-center gap-2 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
                @click="openStatusModal(activity)"
              >
                <LucideSend class="h-4 w-4" />
                送呈
              </button>
            </div>
          </div>
        </div>

        <div class="grid gap-4 px-5 py-4 lg:grid-cols-3">
          <div class="rounded-md bg-gray-50 px-3 py-3">
            <div class="mb-2 flex items-center gap-2 text-sm font-medium text-gray-800">
              <LucideMapPin class="h-4 w-4 text-teal-700" />
              場地
            </div>
            <p class="text-sm text-gray-600">{{ venueText(activity) }}</p>
          </div>

          <div class="rounded-md bg-gray-50 px-3 py-3">
            <div class="mb-2 flex items-center gap-2 text-sm font-medium text-gray-800">
              <LucideCalendarDays class="h-4 w-4 text-teal-700" />
              活動日期
            </div>
            <p class="text-sm text-gray-600">
              {{ formatDateRange(activity.activityStartDate, activity.activityEndDate) }}
            </p>
          </div>

          <div class="rounded-md bg-gray-50 px-3 py-3">
            <div class="mb-2 flex items-center gap-2 text-sm font-medium text-gray-800">
              <LucideClock3 class="h-4 w-4 text-teal-700" />
              結案期限
            </div>
            <p class="text-sm text-gray-600">{{ formatDate(activity.closureDueDate) }}</p>
          </div>
        </div>

        <div class="grid gap-x-6 gap-y-3 border-t border-gray-100 px-5 py-4 text-sm md:grid-cols-3">
          <div>
            <span class="text-gray-500">進場</span>
            <p class="mt-1 text-gray-800">{{ formatDateRange(activity.moveInStartDate, activity.moveInEndDate) }}</p>
          </div>
          <div>
            <span class="text-gray-500">撤場</span>
            <p class="mt-1 text-gray-800">{{ formatDateRange(activity.moveOutStartDate, activity.moveOutEndDate) }}</p>
          </div>
          <div>
            <span class="text-gray-500">聯絡人</span>
            <p class="mt-1 text-gray-800">{{ contactText(activity.primaryContact) }}</p>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideFileCheck class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">目前沒有符合條件的活動。</p>
    </div>

    <Teleport to="body">
      <div
        v-if="selectedActivity"
        class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/50 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="case-closure-submit-title"
        @click.self="closeStatusModal"
      >
        <div class="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
          <div class="flex items-start justify-between border-b border-gray-100 px-6 py-5">
            <div>
              <h2 id="case-closure-submit-title" class="text-xl font-semibold text-gray-900">更新結案狀態</h2>
              <p class="mt-1 text-sm text-gray-500">
                {{ selectedActivity.activityName || '未命名活動' }}
              </p>
            </div>
            <button
              type="button"
              class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              :disabled="switchingStatus"
              aria-label="關閉"
              @click="closeStatusModal"
            >
              <LucideX class="h-5 w-5" />
            </button>
          </div>

          <div class="space-y-3 px-6 py-5">
            <p class="text-sm font-medium text-gray-700">請選擇本次要執行的動作：</p>
            <button
              v-for="action in selectedActions"
              :key="action.value"
              type="button"
              class="flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors"
              :class="selectedTransition === action.value
                ? 'border-teal-600 bg-teal-50 ring-1 ring-teal-600'
                : 'border-gray-200 hover:border-teal-200 hover:bg-gray-50'"
              :disabled="switchingStatus"
              @click="selectedTransition = action.value"
            >
              <span
                class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                :class="selectedTransition === action.value ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-500'"
              >
                <component :is="action.icon" class="h-4 w-4" />
              </span>
              <span>
                <span class="block text-sm font-semibold text-gray-900">{{ action.label }}</span>
                <span class="mt-1 block text-sm text-gray-500">{{ action.description }}</span>
              </span>
            </button>

            <div class="pt-2">
              <label for="case-closure-transition-note" class="text-sm font-medium text-gray-700">
                處理說明 <span class="font-normal text-gray-400">（選填）</span>
              </label>
              <textarea
                id="case-closure-transition-note"
                v-model="transitionNote"
                rows="3"
                maxlength="1000"
                class="mt-2 block w-full resize-y rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-gray-50"
                placeholder="例如：補件項目、退回原因或結案說明"
                :disabled="switchingStatus"
              />
              <p class="mt-1 text-right text-xs text-gray-400">{{ transitionNote.length }} / 1000</p>
            </div>

            <p v-if="transitionError" class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {{ transitionError }}
            </p>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-100 bg-gray-50 px-6 py-4">
            <button
              type="button"
              class="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-200 disabled:opacity-50"
              :disabled="switchingStatus"
              @click="closeStatusModal"
            >
              取消
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="!selectedAction || switchingStatus"
              @click="submitStatusTransition"
            >
              <LucideLoader2 v-if="switchingStatus" class="h-4 w-4 animate-spin" />
              <LucideSend v-else class="h-4 w-4" />
              {{ selectedAction?.label || '確認送呈' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
