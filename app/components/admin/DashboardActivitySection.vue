<script setup lang="ts">
import dayjs from 'dayjs'
import ActivityDateNavigator from '~/components/admin/ActivityDateNavigator.vue'
import { VENUES } from '~~/shared/constants/venues'

interface DailyOverviewActivity {
  id: string
  activityName: string
  organizationName: string
}

interface DailyOverview {
  date: string
  venues: Record<string, DailyOverviewActivity[]>
}

const props = withDefaults(defineProps<{
  title: string
  description: string
  selectedDate: string
  overview?: DailyOverview | null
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

const venuesWithActivities = computed(() => VENUES
  .map(venue => ({
    ...venue,
    activities: props.overview?.venues?.[venue.id] || [],
  }))
  .filter(venue => venue.activities.length > 0))

const activityCount = computed(() => new Set(
  venuesWithActivities.value
    .flatMap(venue => venue.activities)
    .map(activity => activity.id),
).size)

const selectedDateLabel = computed(() => dayjs(props.selectedDate).format('YYYY/MM/DD'))
</script>

<template>
  <section class="mb-6 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
    <div class="flex flex-col gap-4 border-b border-gray-100 px-5 py-5 sm:flex-row sm:items-start sm:justify-between lg:px-6">
      <div class="flex items-center gap-3">
        <div class="rounded-lg bg-indigo-50 p-2">
          <LucideListChecks class="h-5 w-5 text-indigo-700" />
        </div>
        <div>
          <h2 class="text-lg font-semibold text-gray-900">{{ title }}</h2>
          <p class="text-sm text-gray-500">{{ selectedDateLabel }} {{ description }}</p>
        </div>
      </div>
      <ActivityDateNavigator
        v-model="selectedDateModel"
        :visible-day-count="3"
        :show-counts="false"
        compact
        class="w-full sm:w-96 lg:w-[27rem]"
      />
    </div>

    <div class="grid grid-cols-2 border-b border-gray-100 bg-gray-50/70">
      <div class="border-r border-gray-100 px-5 py-4 lg:px-6">
        <p class="text-xs font-medium text-gray-500">{{ activityCountLabel }}</p>
        <p class="mt-1 text-2xl font-bold text-gray-900">{{ activityCount }}</p>
      </div>
      <div class="px-5 py-4 lg:px-6">
        <p class="text-xs font-medium text-gray-500">使用場地</p>
        <p class="mt-1 text-2xl font-bold text-gray-900">{{ venuesWithActivities.length }}</p>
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
        @click="emit('refresh')"
      >
        重新載入
      </button>
    </div>

    <div v-else-if="venuesWithActivities.length === 0" class="px-5 py-12 text-center lg:px-6">
      <div class="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-gray-100">
        <LucideCalendarX2 class="h-5 w-5 text-gray-400" />
      </div>
      <p class="mt-3 text-sm font-medium text-gray-700">{{ emptyMessage }}</p>
      <p class="mt-1 text-xs text-gray-400">可切換日期查看其他活動</p>
    </div>

    <div v-else class="grid gap-3 p-4 sm:grid-cols-2 lg:p-6 xl:grid-cols-3">
      <article
        v-for="venue in venuesWithActivities"
        :key="venue.id"
        class="rounded-xl border border-gray-200 p-4"
      >
        <div class="flex items-start justify-between gap-3">
          <h3 class="font-semibold text-gray-900">{{ venue.name }}</h3>
          <span class="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">
            {{ venue.category === 'indoor' ? '室內' : '室外' }}
          </span>
        </div>
        <ul class="mt-3 space-y-3">
          <li
            v-for="activity in venue.activities"
            :key="`${venue.id}-${activity.id}`"
            class="border-l-2 border-teal-500 pl-3"
          >
            <p class="text-sm font-medium leading-5 text-gray-800">{{ activity.activityName }}</p>
            <p class="mt-0.5 text-xs text-gray-500">{{ activity.organizationName }}</p>
          </li>
        </ul>
      </article>
    </div>
  </section>
</template>
