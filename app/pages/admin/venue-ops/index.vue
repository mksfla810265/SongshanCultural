<script setup lang="ts">
import dayjs from 'dayjs'
import ActivityDateNavigator from '~/components/admin/ActivityDateNavigator.vue'
import ActivityStatusBadge from '~/components/admin/ActivityStatusBadge.vue'
import { activityContactText, type ActivityListContacts } from '~/utils/activityContacts'
import { parkClosureDateSuffix } from '~/utils/activityDateRange'
import { OPERATIONS_ACTIVITY_SEARCH_API } from '~~/shared/constants/activity-search'
import { getVenueNames } from '~~/shared/constants/venues'
import type { Role } from '~~/shared/constants/roles'
import type { ApplicationStatus } from '~~/shared/types'

definePageMeta({ layout: 'admin' })

interface StaffUser {
  id: string
  name: string
  account: string
  email?: string | null
  role: Role
}

interface ActivityAssignment {
  id: string
  assignee?: StaffUser | null
  assigner?: StaffUser | null
  assignedAt?: string
}

interface VenueOpsActivity extends ActivityListContacts {
  id: string
  status: ApplicationStatus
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
  activityType?: string
  admissionType?: string
  activityDescription?: string
  assignments?: ActivityAssignment[]
}

const today = dayjs().format('YYYY-MM-DD')
const route = useRoute()
const router = useRouter()
const basePath = useActivitySearchBasePath()
const operationsSearch = useOperationsActivitySearch()
const activitiesEndpoint = computed(() => operationsSearch.value
  ? OPERATIONS_ACTIVITY_SEARCH_API
  : '/api/admin/venue-ops/activities')
const initialDate = routeDate(route.query.date) || today
const selectedDate = ref(initialDate)
const selectedOrganizationNames = ref<string[]>([])
const initialDay = dayjs(initialDate)
const weekStart = initialDay.subtract((initialDay.day() + 6) % 7, 'day')
const visibleDateRange = shallowRef({
  startDate: weekStart.format('YYYY-MM-DD'),
  endDate: weekStart.add(6, 'day').format('YYYY-MM-DD'),
})

const { data: rawActivities, status, error } = useFetch<VenueOpsActivity[]>(activitiesEndpoint, {
  query: computed(() => ({ scheduleScope: 'daily', date: selectedDate.value })),
  default: () => [],
})

const { data: countOverview } = useFetch<{ counts: Record<string, number> }>(activitiesEndpoint, {
  key: computed(() => `activity-search-counts:${activitiesEndpoint.value}`),
  query: computed(() => ({ scheduleScope: 'daily', ...visibleDateRange.value, summaryOnly: 1 })),
})

const activityCounts = computed(() => countOverview.value?.counts ?? {})

const selectedDateTitle = computed(() => dayjs(selectedDate.value).format('YYYY/MM/DD'))

const availableOrganizationOptions = computed(() => {
  const options = new Map<string, string>()
  for (const activity of rawActivities.value) {
    const organizationName = activity.organizationName?.trim()
    if (organizationName) {
      const activityName = activity.activityName?.trim() || '未命名活動'
      options.set(organizationName, `${activityName}(${organizationName})`)
    } else {
      options.set('', '未填寫單位')
    }
  }
  return Array.from(options, ([name, label]) => ({ name, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-Hant'))
})

const availableOrganizationNames = computed(() => availableOrganizationOptions.value.map(option => option.name))

const allOrganizationsSelected = computed(() =>
  availableOrganizationNames.value.length > 0
  && availableOrganizationNames.value.every(organizationName => selectedOrganizationNames.value.includes(organizationName)),
)

const activities = computed(() => {
  if (selectedOrganizationNames.value.length === 0) return []

  return rawActivities.value.filter(activity =>
    selectedOrganizationNames.value.includes(activity.organizationName?.trim() || ''),
  )
})

const currentActivityCount = computed(() => activities.value.length)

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
    if (!nextDate || nextDate === selectedDate.value) return

    selectedDate.value = nextDate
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

function setVisibleDateRange(range: { startDate: string, endDate: string }) {
  if (range.startDate === visibleDateRange.value.startDate && range.endDate === visibleDateRange.value.endDate) return
  visibleDateRange.value = range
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

function venueText(activity: VenueOpsActivity) {
  const names = getVenueNames(activity.venueIds || [])
  if (names.length) return names.join('、')
  return activity.venueName || '-'
}

function assignerText(activity: VenueOpsActivity) {
  const assignment = activity.assignments?.find((item) => item.assigner)
  return assignment?.assigner?.name ? `由 ${assignment.assigner.name} 指派` : ''
}

function assigneeNames(activity: VenueOpsActivity) {
  const names = activity.assignments
    ?.map(assignment => assignment.assignee?.name?.trim())
    .filter((name): name is string => Boolean(name)) ?? []

  return [...new Set(names)].join('、') || '尚未指派'
}

</script>

<template>
  <div class="space-y-6">
    <div>
      <div class="flex flex-wrap items-center gap-3">
        <h1 class="text-2xl font-semibold text-gray-900">活動查詢</h1>
        <span class="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-700 ring-1 ring-teal-100">
          <LucideCalendarCheck class="h-4 w-4" />
          {{ currentActivityCount }}
        </span>
      </div>
      <p class="mt-1 text-sm text-gray-500">依日期與活動單位檢視每日場務活動資料</p>
    </div>

    <div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <ActivityDateNavigator
        v-model="selectedDate"
        :counts="activityCounts"
        @range-change="setVisibleDateRange"
      />

      <fieldset class="mt-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <legend class="text-sm font-medium text-gray-700">本日活動</legend>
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
      <h2 class="text-lg font-semibold text-gray-900">{{ selectedDateTitle }} 場務活動</h2>
      <span class="text-sm text-gray-500">共 {{ activities.length }} 件</span>
    </div>

    <p v-if="error" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      活動資料載入失敗
    </p>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="activities.length > 0" class="space-y-4">
      <div
        v-for="activity in activities"
        :key="activity.id"
        class="rounded-lg border border-gray-200 bg-white shadow-sm"
      >
        <div class="border-b border-gray-100 p-5">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 class="font-semibold text-gray-900">{{ activity.activityName || '未命名活動' }}</h3>
              <p class="mt-1 text-sm text-gray-500">{{ activity.organizationName || '-' }}</p>
            </div>
            <div class="flex flex-col items-start gap-1 sm:items-end">
              <div class="flex flex-wrap items-center gap-1.5 sm:justify-end">
                <span class="inline-flex min-w-0 items-center gap-1 rounded-md bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-700 ring-1 ring-inset ring-teal-100">
                  <LucideUserRound class="h-3.5 w-3.5 shrink-0" />
                  <span class="truncate">維運指派：{{ assigneeNames(activity) }}</span>
                </span>
                <span class="inline-flex w-fit rounded-md bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600">
                  #{{ activity.id }}
                </span>
                <ActivityStatusBadge :status="activity.status" />
              </div>
              <span v-if="assignerText(activity)" class="text-xs text-gray-500">
                {{ assignerText(activity) }}
              </span>
              <NuxtLink
                :to="{ path: `${basePath}/${activity.id}`, query: { date: selectedDate } }"
                class="mt-2 inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
              >
                <LucideExternalLink class="h-4 w-4" />
                查看詳情
              </NuxtLink>
            </div>
          </div>
        </div>

        <div class="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span class="text-xs text-gray-400">進場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.moveInStartDate || '-' }} ~ {{ activity.moveInEndDate || '-' }}{{ parkClosureDateSuffix(activity.moveInStartDate, activity.moveInEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">活動日期</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.activityStartDate || '-' }} ~ {{ activity.activityEndDate || '-' }}{{ parkClosureDateSuffix(activity.activityStartDate, activity.activityEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">撤場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.moveOutStartDate || '-' }} ~ {{ activity.moveOutEndDate || '-' }}{{ parkClosureDateSuffix(activity.moveOutStartDate, activity.moveOutEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">使用場地</span>
            <p class="text-sm font-medium text-gray-700">{{ venueText(activity) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">主要聯絡人</span>
            <p class="text-sm font-medium text-gray-700">{{ activityContactText(activity, 'name') }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">聯絡電話</span>
            <p class="text-sm font-medium text-gray-700">{{ activityContactText(activity, 'phone') }}</p>
          </div>
        </div>

      </div>
    </div>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideCalendarX class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">該日期沒有場務活動</p>
    </div>
  </div>
</template>
