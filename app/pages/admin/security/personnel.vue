<script setup lang="ts">
import dayjs from 'dayjs'
import ActivityDateNavigator from '~/components/admin/ActivityDateNavigator.vue'
import { getVenueNames } from '~~/shared/constants/venues'
import type { CoordinationMeetingRecord } from '~~/shared/types/coordination-meeting'

definePageMeta({ layout: 'admin' })

interface PersonnelEntry {
  name?: string | null
  phone?: string | null
  responsibility?: string | null
}

interface SecurityPersonnelActivity {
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
  activityDescription?: string | null
  activityType?: string | null
  admissionType?: string | null
  personnel?: PersonnelEntry[]
  coordinationMeetings?: CoordinationMeetingRecord[]
}

const today = dayjs().format('YYYY-MM-DD')
const route = useRoute()
const router = useRouter()
const initialDate = routeDate(route.query.date) || today
const selectedDate = ref(initialDate)
const selectedOrganizationNames = ref<string[]>([])

const { data: rawActivities, status, error } = useFetch<SecurityPersonnelActivity[]>('/api/admin/security/personnel', {
  query: computed(() => ({ date: selectedDate.value })),
  watch: [selectedDate],
  default: () => [],
})

const { activityCounts, setVisibleDateRange } = useActivityDateCounts<SecurityPersonnelActivity>(
  'security-personnel-counts',
  '/api/admin/security/personnel',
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

const availableOrganizationNames = computed(() => {
  return availableOrganizationOptions.value.map(option => option.name)
})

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
  return `${start || '-'} ~ ${end || '-'}`
}

function venueText(activity: SecurityPersonnelActivity) {
  const names = getVenueNames(activity.venueIds || [])
  if (names.length) return names.join('、')
  if (activity.venueNames?.length) return activity.venueNames.join('、')
  if (activity.venueName) return activity.venueName
  return '-'
}

function formatPhone(phone?: string | null) {
  const original = phone?.trim()
  if (!original) return '-'

  const digits = original.replace(/\D/g, '')
  if (!/^09\d{8}$/.test(digits)) return original

  return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`
}

function personnelRows(activity: SecurityPersonnelActivity) {
  return (activity.personnel || [])
    .map(person => ({
      name: person?.name?.trim() || '',
      phone: person?.phone?.trim() || '',
      responsibility: person?.responsibility?.trim() || '',
    }))
    .filter(person => person.name || person.phone || person.responsibility)
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <div class="flex flex-wrap items-center gap-3">
        <h1 class="text-2xl font-semibold text-gray-900">場地使用負責人員</h1>
        <span class="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-700 ring-1 ring-teal-100">
          <LucideCalendarCheck class="h-4 w-4" />
          {{ currentActivityCount }}
        </span>
      </div>
      <p class="mt-1 text-sm text-gray-500">依日期與活動單位檢視活動資訊與負責人員名單。</p>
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
      <h2 class="text-lg font-semibold text-gray-900">{{ selectedDateTitle }} 場地使用負責人員</h2>
      <span class="text-sm text-gray-500">共 {{ activities.length }} 筆</span>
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
            <span class="inline-flex w-fit rounded-md bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600">
              #{{ activity.id }}
            </span>
          </div>
        </div>

        <div class="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span class="text-xs text-gray-400">活動日期</span>
            <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.activityStartDate, activity.activityEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">進場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.moveInStartDate, activity.moveInEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">退場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.moveOutStartDate, activity.moveOutEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">租用場地</span>
            <p class="text-sm font-medium text-gray-700">{{ venueText(activity) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">活動類型</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.activityType || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">入場方式</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.admissionType || '-' }}</p>
          </div>
          <div class="sm:col-span-2">
            <span class="text-xs text-gray-400">活動說明</span>
            <p class="mt-1 whitespace-pre-line text-sm text-gray-700">{{ activity.activityDescription || '-' }}</p>
          </div>
        </div>

        <div class="border-t border-gray-100 px-5 py-4">
          <div class="mb-3 flex items-center gap-2 text-sm font-medium text-gray-800">
            <LucideUsers class="h-4 w-4 text-teal-700" />
            負責人員名單
          </div>

          <div v-if="personnelRows(activity).length" class="grid gap-2 lg:grid-cols-2">
            <div
              v-for="(person, index) in personnelRows(activity)"
              :key="index"
              class="rounded-md border border-gray-200 px-3 py-2"
            >
              <p class="flex flex-wrap items-baseline gap-x-1.5 text-sm font-medium text-gray-800">
                <span>{{ person.name || '-' }}</span>
                <span class="text-gray-300" aria-hidden="true">．</span>
                <span class="tabular-nums text-gray-700">{{ formatPhone(person.phone) }}</span>
              </p>
              <p v-if="person.responsibility" class="mt-0.5 text-xs text-gray-500">{{ person.responsibility }}</p>
            </div>
          </div>

          <p v-else class="text-sm text-gray-500">無負責人員名單</p>
        </div>

        <div class="border-t border-gray-100 px-5 py-4">
          <ReadOnlyCoordinationMeetings :meetings="activity.coordinationMeetings || []" />
        </div>
      </div>
    </div>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideUserX class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">查無符合條件的活動負責人員資料</p>
    </div>
  </div>
</template>
