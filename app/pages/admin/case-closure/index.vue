<script setup lang="ts">
definePageMeta({ layout: 'admin' })

type ClosureStatus =
  | 'applicant-filling'
  | 'pending'
  | 'review-ops'
  | 'review-accounting'
  | 'review-final'
  | 'completed'

type CaseClosureActivity = {
  id: string
  activityName: string
  organizationName: string
  venueName: string
  activityPeriod: string
  moveOutEndDate?: string
  closureDueDate?: string
  closureStatus: ClosureStatus
}

const statusFilter = ref<'all' | ClosureStatus>('all')

const { data: activities, status } = useFetch('/api/admin/case-closure', {
  query: computed(() => ({ status: statusFilter.value })),
  watch: [statusFilter],
})

const filterOptions: Record<'all' | ClosureStatus, string> = {
  all: '全部',
  'applicant-filling': '活動單位填寫中',
  pending: '待結案',
  'review-ops': '維運審核中',
  'review-accounting': '會計審核中',
  'review-final': '決行審核中',
  completed: '已結案',
}

const statusLabels: Record<ClosureStatus, string> = {
  'applicant-filling': '活動單位填寫中',
  pending: '待結案',
  'review-ops': '維運審核中',
  'review-accounting': '會計審核中',
  'review-final': '決行審核中',
  completed: '已結案',
}

const statusColors: Record<ClosureStatus, string> = {
  'applicant-filling': 'bg-gray-50 text-gray-700 ring-gray-200',
  pending: 'bg-amber-50 text-amber-700 ring-amber-100',
  'review-ops': 'bg-blue-50 text-blue-700 ring-blue-100',
  'review-accounting': 'bg-cyan-50 text-cyan-700 ring-cyan-100',
  'review-final': 'bg-orange-50 text-orange-700 ring-orange-100',
  completed: 'bg-green-50 text-green-700 ring-green-100',
}

const approvalStatusMap: Record<string, ClosureStatus> = {
  operations: 'review-ops',
  ops: 'review-ops',
  accounting: 'review-accounting',
  executive: 'review-final',
  final: 'review-final',
}

const rawActivities = computed(() =>
  Array.isArray(activities.value) ? activities.value as Record<string, any>[] : [],
)

const normalizedActivities = computed<CaseClosureActivity[]>(() => {
  return rawActivities.value.map(activity => ({
    id: String(activity.id ?? activity.activityId ?? ''),
    activityName: activity.activityName || '未命名活動',
    organizationName: activity.organizationName || '未填寫活動單位',
    venueName: activity.venueName || '未填寫場地',
    activityPeriod: activity.activityPeriod || '未填寫活動期間',
    moveOutEndDate: activity.moveOutEndDate,
    closureDueDate: activity.closureDueDate,
    closureStatus: normalizeClosureStatus(activity),
  }))
})

const filteredActivities = computed(() => {
  if (statusFilter.value === 'all') {
    return normalizedActivities.value
  }

  return normalizedActivities.value.filter(activity => activity.closureStatus === statusFilter.value)
})

function normalizeClosureStatus(activity: Record<string, any>): ClosureStatus {
  if (isClosureStatus(activity.closureStatus)) {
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

  return approvalStatusMap[firstPending.role] ?? 'pending'
}

function isClosureStatus(value: unknown): value is ClosureStatus {
  return typeof value === 'string' && value in statusLabels
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">結案列表</h1>
      <p class="mt-1 text-sm text-gray-500">顯示 applications 資料表中的活動資料，依撤場期限與結案進度顯示目前狀態。</p>
    </div>

    <div class="mb-6 flex flex-wrap gap-2">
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

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="filteredActivities.length > 0" class="space-y-3">
      <NuxtLink
        v-for="activity in filteredActivities"
        :key="activity.id"
        :to="`/admin/case-closure/${activity.id}`"
        class="block rounded-lg border border-gray-200 bg-white p-5 shadow-sm transition-all hover:border-teal-200 hover:shadow-md"
      >
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0">
            <h3 class="font-semibold text-gray-900">{{ activity.activityName }}</h3>
            <p class="mt-1 text-sm text-gray-500">
              {{ activity.organizationName }} · {{ activity.venueName }}
            </p>
            <p class="mt-1 text-xs text-gray-400">
              活動期間：{{ activity.activityPeriod }}
            </p>
            <p class="mt-1 text-xs text-gray-400">
              撤場迄日：{{ activity.moveOutEndDate || '未填寫' }}，結案期限：{{ activity.closureDueDate || '未填寫' }}
            </p>
          </div>

          <div class="flex shrink-0 items-center gap-3">
            <span
              class="inline-flex rounded-full px-3 py-1 text-xs font-medium ring-1"
              :class="statusColors[activity.closureStatus]"
            >
              {{ statusLabels[activity.closureStatus] }}
            </span>
            <LucideChevronRight class="h-5 w-5 text-gray-400" />
          </div>
        </div>
      </NuxtLink>
    </div>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideFileCheck class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">目前 applications 資料表沒有可顯示的活動資料。</p>
    </div>
  </div>
</template>
