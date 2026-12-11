<script setup lang="ts">
import dayjs from 'dayjs'
import ActivityDateNavigator from '~/components/admin/ActivityDateNavigator.vue'
import { parkClosureDateSuffix } from '~/utils/activityDateRange'
import { getVenueNames } from '~~/shared/constants/venues'
import type { CoordinationMeetingRecord } from '~~/shared/types/coordination-meeting'

definePageMeta({ layout: 'admin' })

interface VenueUsageActivity {
  id: string
  activityName?: string | null
  organizationName?: string | null
  venueIds?: string[]
  venueName?: string | null
  venueNames?: string[]
  moveInStartDate?: string | null
  moveInEndDate?: string | null
  activityStartDate?: string | null
  activityEndDate?: string | null
  moveOutStartDate?: string | null
  moveOutEndDate?: string | null
  coordinationMeetings?: CoordinationMeetingRecord[]
}

const today = dayjs().format('YYYY-MM-DD')
const route = useRoute()
const router = useRouter()
const initialDate = routeDate(route.query.date) || today
const selectedDate = ref(initialDate)
const selectedOrganizationNames = ref<string[]>([])

const { data: rawActivities, status, error } = useFetch<VenueUsageActivity[]>('/api/admin/electrical/venue-usage-confirmation', {
  query: computed(() => ({ date: selectedDate.value })),
  watch: [selectedDate],
  default: () => [],
})

const { activityCounts, setVisibleDateRange } = useActivityDateCounts<VenueUsageActivity>(
  'electrical-venue-usage-counts',
  '/api/admin/electrical/venue-usage-confirmation',
  initialDate,
)

const selectedDateTitle = computed(() => dayjs(selectedDate.value).format('YYYY/MM/DD'))

const availableOrganizationOptions = computed(() => {
  const options = new Map<string, string>()
  for (const activity of rawActivities.value) {
    const organizationName = activity.organizationName?.trim()
    if (organizationName) {
      const activityName = activity.activityName?.trim() || '未命名活動'
      options.set(organizationName, `${activityName}(${organizationName})`)
    }
  }

  return Array.from(options, ([name, label]) => ({ name, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-Hant'))
})

const availableOrganizationNames = computed(() => availableOrganizationOptions.value.map(option => option.name))

const allOrganizationsSelected = computed(() =>
  availableOrganizationNames.value.length > 0
  && availableOrganizationNames.value.every(name => selectedOrganizationNames.value.includes(name)),
)

const activities = computed(() => {
  if (selectedOrganizationNames.value.length === 0) return []

  return rawActivities.value.filter(activity =>
    selectedOrganizationNames.value.includes(activity.organizationName?.trim() || ''),
  )
})

watch(selectedDate, (date) => {
  if (routeDate(route.query.date) === date) return

  router.replace({
    query: {
      ...route.query,
      date,
    },
  })
})

watch(
  () => route.query.date,
  (date) => {
    const nextDate = routeDate(date)
    if (nextDate && nextDate !== selectedDate.value) {
      selectedDate.value = nextDate
    }
  },
)

watch(availableOrganizationNames, (organizationNames) => {
  selectedOrganizationNames.value = [...organizationNames]
}, { immediate: true })

function routeDate(value: unknown) {
  const dateText = Array.isArray(value) ? value[0] : value
  if (typeof dateText !== 'string') return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return null
  const date = dayjs(dateText)
  return date.isValid() && date.format('YYYY-MM-DD') === dateText ? dateText : null
}

function toggleOrganization(organizationName: string) {
  if (selectedOrganizationNames.value.includes(organizationName)) {
    selectedOrganizationNames.value = selectedOrganizationNames.value.filter(name => name !== organizationName)
    return
  }

  selectedOrganizationNames.value = [...selectedOrganizationNames.value, organizationName]
}

function toggleAllOrganizations() {
  selectedOrganizationNames.value = allOrganizationsSelected.value ? [] : [...availableOrganizationNames.value]
}

function dateRange(start?: string | null, end?: string | null) {
  if (!start && !end) return '-'
  return `${start || '-'} ~ ${end || '-'}${parkClosureDateSuffix(start, end)}`
}

function venueText(activity: VenueUsageActivity) {
  const names = getVenueNames(activity.venueIds || [])
  if (names.length) return names.join('、')
  if (activity.venueNames?.length) return activity.venueNames.join('、')
  return activity.venueName || '-'
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <div class="flex flex-wrap items-center gap-3">
        <h1 class="text-2xl font-semibold text-gray-900">場地使用確認</h1>
        <span class="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-700 ring-1 ring-teal-100">
          <LucideCalendarCheck class="h-4 w-4" />
          {{ activities.length }}
        </span>
      </div>
      <p class="mt-1 text-sm text-gray-500">依日期與活動單位確認使用場地及進場、活動、撤場日期。</p>
    </div>

    <div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <ActivityDateNavigator
        v-model="selectedDate"
        :counts="activityCounts"
        @range-change="setVisibleDateRange"
      />

      <fieldset class="mt-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <legend class="text-sm font-medium text-gray-700">活動單位</legend>
          <label
            v-if="availableOrganizationNames.length"
            class="flex w-fit cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
            :class="allOrganizationsSelected
              ? 'border-teal-500 bg-teal-50 text-teal-700'
              : 'border-gray-200 text-gray-600 hover:border-gray-300'"
          >
            <input
              type="checkbox"
              :checked="allOrganizationsSelected"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              @change="toggleAllOrganizations"
            >
            全選
          </label>
        </div>

        <div v-if="availableOrganizationNames.length === 0" class="rounded-lg border-2 border-dashed border-gray-200 py-6 text-center text-sm text-gray-500">
          當天沒有可篩選的活動單位
        </div>

        <div v-else class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <label
            v-for="option in availableOrganizationOptions"
            :key="option.name"
            class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
            :class="selectedOrganizationNames.includes(option.name)
              ? 'border-teal-500 bg-teal-50 text-teal-700'
              : 'border-gray-200 hover:border-gray-300'"
          >
            <input
              type="checkbox"
              :value="option.name"
              :checked="selectedOrganizationNames.includes(option.name)"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              @change="toggleOrganization(option.name)"
            >
            {{ option.label }}
          </label>
        </div>
      </fieldset>
    </div>

    <div class="flex items-center justify-between">
      <h2 class="text-lg font-semibold text-gray-900">{{ selectedDateTitle }} 場地使用確認</h2>
      <span class="text-sm text-gray-500">共 {{ activities.length }} 筆</span>
    </div>

    <p v-if="error" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      活動資料載入失敗
    </p>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="activities.length" class="space-y-4">
      <div
        v-for="activity in activities"
        :key="activity.id"
        class="grid gap-4 rounded-lg border border-gray-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
      >
        <div class="border-b border-gray-100 pb-4 sm:col-span-2 lg:col-span-4">
          <h3 class="font-semibold text-gray-900">{{ activity.activityName || '未命名活動' }}</h3>
          <p class="mt-1 text-sm text-gray-500">{{ activity.organizationName || '-' }}</p>
        </div>
        <div>
          <span class="text-xs text-gray-400">場地</span>
          <p class="text-sm font-medium text-gray-700">{{ venueText(activity) }}</p>
        </div>
        <div>
          <span class="text-xs text-gray-400">進場日期</span>
          <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.moveInStartDate, activity.moveInEndDate) }}</p>
        </div>
        <div>
          <span class="text-xs text-gray-400">活動日期</span>
          <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.activityStartDate, activity.activityEndDate) }}</p>
        </div>
        <div>
          <span class="text-xs text-gray-400">撤場日期</span>
          <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.moveOutStartDate, activity.moveOutEndDate) }}</p>
        </div>
        <ReadOnlyCoordinationMeetings
          class="sm:col-span-2 lg:col-span-4"
          :meetings="activity.coordinationMeetings || []"
        />
      </div>
    </div>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideCalendarX class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">查無符合條件的場地使用資料</p>
    </div>
  </div>
</template>
