<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const statusFilter = ref('all')

const { data: activities, status } = useFetch('/api/admin/case-closure', {
  query: computed(() => ({ status: statusFilter.value })),
  watch: [statusFilter],
})

const statusLabels: Record<string, string> = {
  pending: '待結案',
  'review-ops': '維運審核中',
  'review-business': '業務審核中',
  'review-accounting': '會計審核中',
  'review-final': '決行審核中',
  completed: '已結案',
}

const statusColors: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700',
  'review-ops': 'bg-blue-50 text-blue-700',
  'review-business': 'bg-purple-50 text-purple-700',
  'review-accounting': 'bg-cyan-50 text-cyan-700',
  'review-final': 'bg-orange-50 text-orange-700',
  completed: 'bg-green-50 text-green-700',
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">結案列表</h1>
      <p class="mt-1 text-sm text-gray-500">管理活動結案審核流程</p>
    </div>

    <!-- Status Filter -->
    <div class="mb-6 flex flex-wrap gap-2">
      <button
        v-for="(label, key) in { all: '全部', pending: '待結案', 'review-ops': '維運審核中', 'review-business': '業務審核中', 'review-accounting': '會計審核中', 'review-final': '決行審核中', completed: '已結案' }"
        :key="key"
        type="button"
        class="rounded-full px-3 py-1.5 text-sm font-medium transition-colors"
        :class="statusFilter === key ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'"
        @click="statusFilter = key as string"
      >
        {{ label }}
      </button>
    </div>

    <!-- Loading -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <!-- Activity List -->
    <div v-else-if="activities && (activities as any[]).length > 0" class="space-y-3">
      <NuxtLink
        v-for="activity in (activities as any[])"
        :key="activity.id"
        :to="`/admin/case-closure/${activity.id}`"
        class="block rounded-xl border border-gray-200 bg-white p-5 shadow-sm hover:border-teal-200 hover:shadow-md transition-all"
      >
        <div class="flex items-center justify-between">
          <div>
            <h3 class="font-semibold text-gray-900">{{ activity.activityName }}</h3>
            <p class="mt-1 text-sm text-gray-500">
              {{ activity.organizationName }} · {{ activity.venueName }}
            </p>
            <p class="mt-1 text-xs text-gray-400">
              活動期間：{{ activity.activityPeriod }}
            </p>
          </div>
          <div class="flex items-center gap-3">
            <span
              class="inline-flex rounded-full px-3 py-1 text-xs font-medium"
              :class="statusColors[activity.closureStatus] || 'bg-gray-100 text-gray-600'"
            >
              {{ statusLabels[activity.closureStatus] || activity.closureStatus }}
            </span>
            <LucideChevronRight class="h-5 w-5 text-gray-400" />
          </div>
        </div>
      </NuxtLink>
    </div>

    <!-- Empty State -->
    <div v-else class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideFileCheck class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">沒有符合篩選條件的結案資料</p>
    </div>
  </div>
</template>
