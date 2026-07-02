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
  activityType?: string
  admissionType?: string
  activityDescription?: string
  applicationStatus?: string
  closureDueDate?: string
  closureStatus?: ClosureStatus | LegacyClosureStatus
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

const { data: activities, status, error } = useFetch<CaseClosureActivity[]>('/api/admin/operations/case-closure', {
  query: computed(() => statusFilter.value === 'all' ? {} : { status: statusFilter.value }),
  watch: [statusFilter],
  default: () => [],
})

const filterOptions: Record<'all' | ClosureStatus, string> = {
  all: '全部',
  pending: '待結案',
  'review-handler': '承辦人員',
  'review-manager': '管理人',
  completed: '結案',
}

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

const applicationStatusLabels: Record<string, string> = {
  draft: '草稿',
  submitted: '已送出',
  reviewing: '審核中',
  approved: '已核准',
  rejected: '已退件',
  closed: '已結案',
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
  if (activity.venueName) return activity.venueName
  const names = getVenueNames(activity.venueIds || [])
  return names.length ? names.join('、') : '-'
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
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold text-gray-900">結案作業</h1>
      <p class="mt-1 text-sm text-gray-500">顯示活動單位的活動資料，尚未填妥結案資料時狀態為待結案。</p>
    </div>

    <div class="flex flex-wrap gap-2">
      <button
        v-for="(label, key) in filterOptions"
        :key="key"
        type="button"
        class="rounded-full px-3 py-1.5 text-sm font-medium transition-colors"
        :class="statusFilter === key ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'"
        @click="statusFilter = key"
      >
        {{ label }}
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
                <span class="rounded-full bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-100">
                  {{ applicationStatusLabels[activity.applicationStatus || ''] || activity.applicationStatus || '未送出' }}
                </span>
              </div>
              <h2 class="mt-3 text-lg font-semibold text-gray-900">
                {{ activity.activityName || '未命名活動' }}
              </h2>
              <p class="mt-1 text-sm text-gray-500">
                {{ activity.organizationName || '未填寫活動單位' }}
              </p>
            </div>

            <NuxtLink
              :to="`/admin/operations/case-closure/${activity.id}`"
              class="inline-flex w-fit items-center gap-2 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              <LucideFileCheck class="h-4 w-4" />
              查看結案
            </NuxtLink>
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

        <div class="grid gap-x-6 gap-y-3 border-t border-gray-100 px-5 py-4 text-sm md:grid-cols-2 xl:grid-cols-3">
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
          <div>
            <span class="text-gray-500">活動類型</span>
            <p class="mt-1 text-gray-800">{{ activity.activityType || '-' }}</p>
          </div>
          <div>
            <span class="text-gray-500">入場方式</span>
            <p class="mt-1 text-gray-800">{{ activity.admissionType || '-' }}</p>
          </div>
          <div>
            <span class="text-gray-500">活動說明</span>
            <p class="mt-1 line-clamp-2 text-gray-800">{{ activity.activityDescription || '-' }}</p>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideFileCheck class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">目前沒有符合條件的活動。</p>
    </div>
  </div>
</template>
