<script setup lang="ts">
import dayjs from 'dayjs'
import ActivityTimeSummary from '~/components/admin/ActivityTimeSummary.vue'
import ActivityUnitsPagination from '~/components/admin/ActivityUnitsPagination.vue'
import CaseClosureTransitionDialog from '~/components/admin/CaseClosureTransitionDialog.vue'
import {
  caseClosureContactLines,
  caseClosurePersonnel,
  closureStatusColors,
  closureStatusLabels,
  normalizeClosureStatus,
  type CaseClosureActivityInfo,
  type CaseClosurePersonnel,
  type ClosureStatus,
  type ClosureTransitionTarget,
  type LegacyClosureStatus,
} from '~/utils/caseClosure'
import { getVenueNames } from '~~/shared/constants/venues'

definePageMeta({ layout: 'admin' })

interface CaseClosureActivity extends CaseClosurePersonnel, CaseClosureActivityInfo {
  id: string
  applicationStatus: string
  activityName?: string
  organizationName?: string
  closureDueDate?: string
  closureStatus?: ClosureStatus | LegacyClosureStatus
  allowedClosureTransitions?: ClosureStatus[]
  canReopen?: boolean
  reopenUntil?: string | null
  reopenState?: 'not-closed' | 'reopenable' | 'expired'
  approvalChain?: Array<{ role?: string, approved?: boolean }>
}

const statusFilter = ref<'all' | ClosureStatus>('all')
const keyword = ref('')
const page = ref(1)
const pageSize = 10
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
  { value: 'review-handler', label: closureStatusLabels['review-handler'] },
  { value: 'review-manager', label: closureStatusLabels['review-manager'] },
  { value: 'completed', label: closureStatusLabels.completed },
]

const approvalStatusMap: Record<string, ClosureStatus> = {
  operations: 'review-handler',
  ops: 'review-handler',
  accounting: 'review-manager',
  executive: 'review-manager',
  final: 'review-manager',
}

const visibleActivities = computed(() => {
  const approvedActivities = (activities.value || []).filter(activity => activity.applicationStatus === 'approved')
  if (canViewAllActivities.value) return approvedActivities

  return approvedActivities.filter((activity) => {
    const assigneeIds = [
      activity.assignment?.assignee?.id,
      ...(activity.assignments || []).map(assignment => assignment.assignee?.id),
    ].filter(Boolean)

    return assigneeIds.includes(currentUserId.value || '')
  })
})

const normalizedActivities = computed(() =>
  visibleActivities.value.map(activity => ({
    ...activity,
    id: String(activity.id || ''),
    closureStatus: resolveActivityStatus(activity),
  })),
)

const sortedActivities = computed(() => normalizedActivities.value
  .map(activity => ({ activity, moveOutDate: latestMoveOutDate(activity) }))
  .sort((left, right) => right.moveOutDate.localeCompare(left.moveOutDate))
  .map(({ activity }) => activity))

const filteredActivities = computed(() => {
  const query = keyword.value.trim().toLowerCase()

  return sortedActivities.value.filter((activity) => {
    if (statusFilter.value !== 'all' && activity.closureStatus !== statusFilter.value) return false

    return !query || [activity.activityName, activity.organizationName, venueText(activity)]
      .some(value => value?.toLowerCase().includes(query))
  })
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredActivities.value.length / pageSize)))
const pageStart = computed(() => (page.value - 1) * pageSize)
const pagedActivities = computed(() => filteredActivities.value.slice(pageStart.value, pageStart.value + pageSize))

watch([keyword, statusFilter], () => { page.value = 1 }, { flush: 'sync' })
watch(totalPages, (count) => { page.value = Math.min(page.value, count) })

function calendarSortKey(value?: string | null) {
  const date = value?.trim().slice(0, 10).replaceAll('/', '-') ?? ''
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && dayjs(date).format('YYYY-MM-DD') === date ? date : ''
}

function latestMoveOutDate(activity: CaseClosureActivity) {
  const storedPeriods = activity.venueApplicationDates
  const periods = Array.isArray(storedPeriods) ? storedPeriods : [storedPeriods]
  const latestVenueDate = (boundary: 'start' | 'end') => periods
    .map(period => calendarSortKey(period?.moveOut?.[boundary]))
    .reduce((latest, date) => date > latest ? date : latest, '')

  return latestVenueDate('end') || calendarSortKey(activity.moveOutEndDate)
    || latestVenueDate('start') || calendarSortKey(activity.moveOutStartDate)
}

function resolveActivityStatus(activity: CaseClosureActivity): ClosureStatus {
  const status = normalizeClosureStatus(activity.closureStatus)
  if (status) return status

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

const selectedActivity = ref<ClosureTransitionTarget | null>(null)
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold text-gray-900">結案作業</h1>
      <p class="mt-1 text-sm text-gray-500">僅顯示申請狀態為「已核准」的活動。</p>
    </div>

    <div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <div class="flex flex-wrap gap-2">
        <button
          v-for="option in filterOptions"
          :key="option.value"
          type="button"
          class="rounded-full px-3 py-1.5 text-sm font-medium transition-colors"
          :class="statusFilter === option.value ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'"
          :aria-pressed="statusFilter === option.value"
          @click="statusFilter = option.value"
        >
          {{ option.label }}
        </button>
      </div>
      <div class="relative w-full sm:min-w-64 sm:flex-1">
        <LucideSearch aria-hidden="true" class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          v-model="keyword"
          type="search"
          aria-label="搜尋活動名稱、活動單位或場地"
          placeholder="搜尋活動名稱、活動單位或場地"
          class="w-full rounded-lg border border-gray-200 bg-white py-2 pr-3 pl-9 text-sm text-gray-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
        >
      </div>
    </div>

    <p v-if="error" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      讀取結案活動資料失敗。
    </p>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="pagedActivities.length" class="space-y-4">
      <div
        v-for="(activity, index) in pagedActivities"
        :key="activity.id"
        class="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm"
      >
        <div class="border-b border-gray-100 px-5 py-4">
          <div class="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                  #{{ pageStart + index + 1 }}
                </span>
                <span
                  v-for="person in caseClosurePersonnel(activity)"
                  :key="person.label"
                  class="max-w-full break-words rounded-full px-3 py-1 text-xs font-medium"
                  :class="person.color"
                >
                  {{ person.label }}：{{ person.value }}
                </span>
                <span
                  class="inline-flex rounded-full px-3 py-1 text-xs font-medium ring-1"
                  :class="closureStatusColors[activity.closureStatus]"
                >
                  {{ closureStatusLabels[activity.closureStatus] }}
                </span>
              </div>
              <h2 class="mt-3 text-lg font-semibold text-gray-900">
                <NuxtLink
                  :to="`/admin/operations/${activity.id}`"
                  class="rounded-sm text-teal-700 underline underline-offset-4 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  {{ activity.activityName || '未命名活動' }}
                </NuxtLink>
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
                v-if="activity.allowedClosureTransitions?.length"
                type="button"
                class="inline-flex w-fit items-center gap-2 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
                @click="selectedActivity = activity"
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
              <LucideUserRound class="h-4 w-4 text-teal-700" />
              聯絡人
            </div>
            <p v-for="contact in caseClosureContactLines(activity)" :key="contact" class="text-sm text-gray-600">
              {{ contact }}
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

        <div class="border-t border-gray-100 px-5 py-4">
          <ActivityTimeSummary :basic-info="activity" inline />
        </div>
      </div>

      <ActivityUnitsPagination
        :page="page"
        :total-pages="totalPages"
        aria-label="結案清單分頁"
        @change="page = $event"
      />
    </div>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideFileCheck class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">目前沒有符合條件的活動。</p>
    </div>

    <CaseClosureTransitionDialog v-model="selectedActivity" :refresh="refresh" />
  </div>
</template>
