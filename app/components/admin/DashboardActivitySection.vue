<script setup lang="ts">
import ActivityDateNavigator from '~/components/admin/ActivityDateNavigator.vue'
import ActivityStatusBadge from '~/components/admin/ActivityStatusBadge.vue'
import { formatActivityDateRange } from '~/utils/activityDateRange'
import { getVenueById } from '~~/shared/constants/venues'
import type { DailyActivityOverview } from '~~/shared/types'

const stages = [
  { key: 'moveIn', label: '進場' },
  { key: 'activity', label: '活動' },
  { key: 'moveOut', label: '撤場' },
] as const

const props = withDefaults(defineProps<{
  title: string
  scope: 'all' | 'assigned'
  selectedDate: string
  overview?: DailyActivityOverview | null
  status: string
  error?: unknown
  activityCountLabel?: string
  emptyMessage?: string
}>(), {
  overview: null,
  error: null,
  activityCountLabel: '活動數',
  emptyMessage: '這一天沒有活動',
})

const emit = defineEmits<{
  'update:selectedDate': [value: string]
  'refresh': []
}>()

const selectedDateModel = computed({
  get: () => props.selectedDate,
  set: value => emit('update:selectedDate', value),
})

const activities = computed(() => props.overview?.activities ?? [])
const visibleDateRange = shallowRef<{ startDate: string, endDate: string }>()

const { data: countOverview, refresh: refreshCounts } = useFetch<{ counts: Record<string, number> }>('/api/admin/daily', {
  key: `admin-dashboard-calendar-counts-${props.scope}`,
  query: computed(() => ({
    ...visibleDateRange.value,
    scope: props.scope,
    groupBy: 'activity',
    summaryOnly: 1,
  })),
  immediate: false,
  watch: false,
})

const activityCounts = computed(() => countOverview.value?.counts ?? {})

function setVisibleDateRange(range: { startDate: string, endDate: string }) {
  if (range.startDate === visibleDateRange.value?.startDate && range.endDate === visibleDateRange.value.endDate) return
  visibleDateRange.value = range
  void refreshCounts()
}

function refresh() {
  emit('refresh')
  if (visibleDateRange.value) void refreshCounts()
}
</script>

<template>
  <section class="mb-6 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
    <div class="space-y-4 border-b border-gray-100 px-5 py-5 lg:px-6">
      <div class="flex items-center gap-3">
        <div class="rounded-lg bg-indigo-50 p-2">
          <LucideListChecks class="h-5 w-5 text-indigo-700" aria-hidden="true" />
        </div>
        <h2 class="text-lg font-semibold text-gray-900">{{ title }}</h2>
      </div>
      <ActivityDateNavigator
        v-model="selectedDateModel"
        :counts="activityCounts"
        :visible-day-count="7"
        :mobile-visible-day-count="3"
        compact
        class="w-full"
        @range-change="setVisibleDateRange"
      />
    </div>

    <div class="grid grid-cols-2 border-b border-gray-100 bg-gray-50/70">
      <div class="border-r border-gray-100 px-5 py-4 lg:px-6">
        <p class="text-xs font-medium text-gray-500">{{ activityCountLabel }}</p>
        <p class="mt-1 text-2xl font-bold text-gray-900">{{ overview?.activityCount ?? 0 }}</p>
      </div>
      <div class="px-5 py-4 lg:px-6">
        <p class="text-xs font-medium text-gray-500">使用場地</p>
        <p class="mt-1 text-2xl font-bold text-gray-900">{{ overview?.venueCount ?? 0 }}</p>
      </div>
    </div>

    <div v-if="status === 'pending'" class="flex items-center justify-center gap-2 px-6 py-14 text-sm text-gray-500">
      <LucideLoader2 class="h-5 w-5 animate-spin text-teal-700" />
      載入活動中
    </div>

    <div v-else-if="error" class="px-5 py-10 text-center lg:px-6">
      <LucideCircleAlert class="mx-auto h-8 w-8 text-red-400" />
      <p class="mt-3 text-sm font-medium text-gray-700">活動資料載入失敗</p>
      <button
        type="button"
        class="mt-3 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
        @click="refresh"
      >
        重新載入
      </button>
    </div>

    <div v-else-if="activities.length === 0" class="px-5 py-12 text-center lg:px-6">
      <div class="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-gray-100">
        <LucideCalendarX2 class="h-5 w-5 text-gray-400" />
      </div>
      <p class="mt-3 text-sm font-medium text-gray-700">{{ emptyMessage }}</p>
      <p class="mt-1 text-xs text-gray-400">可切換日期查看其他活動</p>
    </div>

    <div v-else class="grid gap-3 p-4 lg:p-6">
      <article
        v-for="activity in activities"
        :key="activity.id"
        class="overflow-hidden rounded-xl border border-gray-200"
      >
        <header class="flex items-start justify-between gap-3 border-b border-gray-100 bg-gray-50/70 px-4 py-3">
          <div class="min-w-0 wrap-anywhere">
            <h3 class="font-semibold text-gray-900">{{ activity.activityName || '未填活動名稱' }}</h3>
            <p v-if="activity.organizationName" class="mt-0.5 text-sm text-gray-600">{{ activity.organizationName }}</p>
          </div>
          <ActivityStatusBadge :status="activity.status" />
        </header>
        <ul class="divide-y divide-gray-100">
          <li
            v-for="(period, index) in activity.venues"
            :key="`${period.venueId}-${index}`"
            class="grid gap-x-4 gap-y-2 px-4 py-3 lg:grid-cols-[minmax(8rem,1fr)_3fr]"
          >
            <h4 class="wrap-anywhere text-sm font-medium text-gray-900">
              {{ period.venueName || getVenueById(period.venueId)?.name || period.venueId || '未填場地' }}
            </h4>
            <dl class="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
              <div v-for="stage in stages" :key="stage.key" class="flex min-w-0 items-baseline gap-2 sm:block">
                <dt class="shrink-0 text-xs font-medium text-gray-500">{{ stage.label }}</dt>
                <dd class="min-w-0 wrap-anywhere tabular-nums text-gray-800 sm:mt-0.5">
                  {{ formatActivityDateRange(period[stage.key].start, period[stage.key].end) }}
                </dd>
              </div>
            </dl>
          </li>
        </ul>
      </article>
    </div>
  </section>
</template>
