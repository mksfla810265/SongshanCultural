<script setup lang="ts">
import { INDOOR_VENUES, OUTDOOR_VENUES, VENUES } from '~~/shared/constants/venues'
import DateRangePicker from '~/components/form/DateRangePicker.vue'
import { formatDoorAccessStageLabel } from '~/utils/doorAccess'

definePageMeta({ layout: 'admin' })

interface DateRange {
  start: string
  end: string
}

interface VenueApplicationDates {
  venueId: string
  venueName?: string
  moveIn: DateRange
  activity: DateRange
  moveOut: DateRange
}

interface ApplicationItem {
  id: string
  status: string
  updatedAt?: string | null
  basicInfo?: {
    organizationName?: string | null
    unifiedBusinessNumber?: string | null
    activityName?: string | null
    venueIds?: string[] | null
    venueApplicationDates?: VenueApplicationDates[] | null
    moveInStartDate?: string | null
    moveInEndDate?: string | null
    activityStartDate?: string | null
    activityEndDate?: string | null
    moveOutStartDate?: string | null
    moveOutEndDate?: string | null
  } | null
}

interface DoorAccessRow {
  id: string | null
  date: string
  weekday: string
  stageLabel: string
  isExtra: boolean
  scheduledEntryTime: string
  scheduledExitTime: string
  actualEntryTime: string | null
  actualExitTime: string | null
  timeMismatch: boolean
}

interface DoorAccessVenue {
  venueId: string
  venueName: string
  periodStart: string | null
  periodEnd: string | null
  rows: DoorAccessRow[]
}

interface DoorAccessPayload {
  activity: {
    id: string
    activityName: string | null
    organizationName: string | null
  }
  venues: DoorAccessVenue[]
}

interface Filters {
  keyword: string
  venueIds: string[]
  moveInStart: string
  moveInEnd: string
  activityStart: string
  activityEnd: string
  moveOutStart: string
  moveOutEnd: string
}

type DateFilterKey = 'moveInStart' | 'moveInEnd' | 'activityStart' | 'activityEnd' | 'moveOutStart' | 'moveOutEnd'

const filterStages: Array<{ key: string; label: string; startKey: DateFilterKey; endKey: DateFilterKey }> = [
  { key: 'moveIn', label: '進場日期', startKey: 'moveInStart', endKey: 'moveInEnd' },
  { key: 'activity', label: '活動日期', startKey: 'activityStart', endKey: 'activityEnd' },
  { key: 'moveOut', label: '撤場日期', startKey: 'moveOutStart', endKey: 'moveOutEnd' },
]

const filtersExpanded = ref(true)
const filters = reactive<Filters>({
  keyword: '',
  venueIds: [],
  moveInStart: '',
  moveInEnd: '',
  activityStart: '',
  activityEnd: '',
  moveOutStart: '',
  moveOutEnd: '',
})

const {
  data: applications,
  status: applicationStatus,
  error: applicationError,
  refresh: refreshApplications,
} = useFetch<ApplicationItem[]>('/api/applications', {
  query: {
    status: 'draft,submitted,reviewing,approved,rejected,closed',
    page: 1,
    pageSize: 200,
  },
  default: () => [],
})

const selectedApplication = ref<ApplicationItem | null>(null)
const doorAccessData = ref<DoorAccessPayload | null>(null)
const detailStatus = ref<'idle' | 'pending' | 'success' | 'error'>('idle')
const detailError = ref('')
const detailSection = ref<HTMLElement | null>(null)
let detailSequence = 0

const statusLabels: Record<string, string> = {
  draft: '草稿',
  submitted: '已送出',
  reviewing: '審核中',
  approved: '已核准',
  rejected: '退回',
  closed: '已結案',
}

const statusClasses: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600',
  submitted: 'bg-blue-50 text-blue-700',
  reviewing: 'bg-amber-50 text-amber-700',
  approved: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-red-50 text-red-700',
  closed: 'bg-slate-100 text-slate-600',
}

const activeFilterCount = computed(() => Number(Boolean(filters.keyword.trim()))
  + filters.venueIds.length
  + Number(Boolean(filters.moveInStart))
  + Number(Boolean(filters.moveInEnd))
  + Number(Boolean(filters.activityStart))
  + Number(Boolean(filters.activityEnd))
  + Number(Boolean(filters.moveOutStart))
  + Number(Boolean(filters.moveOutEnd)))

const filteredApplications = computed(() => applications.value.filter((application) => {
  const basicInfo = application.basicInfo
  const venueDates = applicationVenueDates(application)
  const keyword = filters.keyword.trim().toLocaleLowerCase()

  if (keyword) {
    const searchable = [
      application.id,
      basicInfo?.activityName,
      basicInfo?.organizationName,
      basicInfo?.unifiedBusinessNumber,
      ...(basicInfo?.venueIds ?? []).map(venueName),
    ].filter(Boolean).join(' ').toLocaleLowerCase()
    if (!searchable.includes(keyword)) return false
  }

  if (filters.venueIds.length > 0 && !venueDates.some(item => filters.venueIds.includes(item.venueId))) {
    return false
  }

  return stageMatches(venueDates, 'moveIn', filters.moveInStart, filters.moveInEnd)
    && stageMatches(venueDates, 'activity', filters.activityStart, filters.activityEnd)
    && stageMatches(venueDates, 'moveOut', filters.moveOutStart, filters.moveOutEnd)
}))

const detailRows = computed(() => doorAccessData.value?.venues.flatMap(venue => venue.rows) ?? [])
const recordedRowCount = computed(() => detailRows.value.filter(hasActualTimes).length)
const mismatchRowCount = computed(() => detailRows.value.filter(isOutsideScheduledTime).length)

function venueName(venueId: string) {
  return VENUES.find(venue => venue.id === venueId)?.name ?? venueId
}

function applicationVenueDates(application: ApplicationItem): VenueApplicationDates[] {
  const basicInfo = application.basicInfo
  const stored = basicInfo?.venueApplicationDates ?? []
  if (stored.length > 0) return stored

  return (basicInfo?.venueIds ?? []).map(venueId => ({
    venueId,
    venueName: venueName(venueId),
    moveIn: { start: basicInfo?.moveInStartDate ?? '', end: basicInfo?.moveInEndDate ?? '' },
    activity: { start: basicInfo?.activityStartDate ?? '', end: basicInfo?.activityEndDate ?? '' },
    moveOut: { start: basicInfo?.moveOutStartDate ?? '', end: basicInfo?.moveOutEndDate ?? '' },
  }))
}

function rangeOverlaps(range: DateRange, filterStart: string, filterEnd: string) {
  if (!filterStart && !filterEnd) return true
  if (!range.start || !range.end) return false
  if (filterStart && range.end < filterStart) return false
  if (filterEnd && range.start > filterEnd) return false
  return true
}

function stageMatches(
  venueDates: VenueApplicationDates[],
  stage: 'moveIn' | 'activity' | 'moveOut',
  start: string,
  end: string,
) {
  return (!start && !end) || venueDates.some(item => rangeOverlaps(item[stage], start, end))
}

function toggleVenue(venueId: string) {
  filters.venueIds = filters.venueIds.includes(venueId)
    ? filters.venueIds.filter(id => id !== venueId)
    : [...filters.venueIds, venueId]
}

function clearFilters() {
  filters.keyword = ''
  filters.venueIds = []
  filters.moveInStart = ''
  filters.moveInEnd = ''
  filters.activityStart = ''
  filters.activityEnd = ''
  filters.moveOutStart = ''
  filters.moveOutEnd = ''
}

function updateFilterRange(startKey: DateFilterKey, endKey: DateFilterKey, range: DateRange) {
  filters[startKey] = range.start
  filters[endKey] = range.end
}

function activityPeriod(application: ApplicationItem) {
  const basicInfo = application.basicInfo
  return formatRange(basicInfo?.activityStartDate, basicInfo?.activityEndDate)
}

function formatDate(value?: string | null) {
  return value ? value.slice(0, 10).replaceAll('-', '/') : '—'
}

function formatRange(start?: string | null, end?: string | null) {
  const startLabel = formatDate(start)
  const endLabel = formatDate(end)
  return startLabel === endLabel ? startLabel : `${startLabel}－${endLabel}`
}

function timeInMinutes(value: string | null) {
  if (!value) return null
  const [hour, minute] = value.split(':').map(Number)
  return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : null
}

function hasActualTimes(row: DoorAccessRow) {
  return Boolean(row.actualEntryTime && row.actualExitTime)
}

function isOutsideScheduledTime(row: DoorAccessRow) {
  const actualEntry = timeInMinutes(row.actualEntryTime)
  const actualExit = timeInMinutes(row.actualExitTime)
  const scheduledEntry = timeInMinutes(row.scheduledEntryTime)
  const scheduledExit = timeInMinutes(row.scheduledExitTime)
  if (actualEntry === null || actualExit === null || scheduledEntry === null || scheduledExit === null) return false
  return actualEntry < scheduledEntry || actualExit > scheduledExit
}

function rowStatus(row: DoorAccessRow) {
  if (!hasActualTimes(row)) return { label: '尚未登錄', className: 'bg-gray-100 text-gray-600' }
  if (isOutsideScheduledTime(row)) return { label: '時間異常', className: 'bg-red-50 text-red-700' }
  return { label: '已登錄', className: 'bg-emerald-50 text-emerald-700' }
}

async function openDoorAccess(application: ApplicationItem) {
  const sequence = ++detailSequence
  selectedApplication.value = application
  doorAccessData.value = null
  detailError.value = ''
  detailStatus.value = 'pending'

  await nextTick()
  detailSection.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  try {
    const response = await $fetch<DoorAccessPayload>(
      `/api/admin/business/activities/${encodeURIComponent(application.id)}/door-access`,
    )
    if (sequence !== detailSequence) return
    doorAccessData.value = response
    detailStatus.value = 'success'
  } catch (cause: any) {
    if (sequence !== detailSequence) return
    detailError.value = cause?.data?.message ?? cause?.message ?? '無法載入開關門紀錄。'
    detailStatus.value = 'error'
  }
}

function closeDoorAccess() {
  detailSequence += 1
  selectedApplication.value = null
  doorAccessData.value = null
  detailError.value = ''
  detailStatus.value = 'idle'
}
</script>

<template>
  <div class="min-w-0 space-y-6">
    <header>
      <h1 class="text-2xl font-bold text-gray-900">場地實際使用時間表</h1>
      <p class="mt-1 text-sm text-gray-500">先從申請列表選擇活動，再查看各場地每日實際開門與關門紀錄。</p>
    </header>

    <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <button
        type="button"
        class="flex w-full items-center justify-between gap-4 text-left"
        :aria-expanded="filtersExpanded"
        @click="filtersExpanded = !filtersExpanded"
      >
        <span class="flex items-center gap-2">
          <LucideFilter class="h-5 w-5 text-teal-700" />
          <span class="text-lg font-semibold text-gray-900">篩選條件</span>
          <span v-if="activeFilterCount" class="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700">
            {{ activeFilterCount }}
          </span>
        </span>
        <LucideChevronUp v-if="filtersExpanded" class="h-5 w-5 text-gray-400" />
        <LucideChevronDown v-else class="h-5 w-5 text-gray-400" />
      </button>

      <Transition name="expand">
        <div v-if="filtersExpanded" class="mt-5 space-y-5 border-t border-gray-100 pt-5">
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700">關鍵字</span>
            <div class="relative">
              <LucideSearch class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                v-model="filters.keyword"
                type="search"
                class="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-3 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="搜尋活動名稱、申請單位、統編、場地或編號"
              />
            </div>
          </label>

          <fieldset>
            <legend class="text-sm font-medium text-gray-700">使用場地</legend>
            <div class="mt-3 space-y-3">
              <div>
                <p class="mb-2 text-xs font-medium text-gray-500">室內場地</p>
                <div class="flex flex-wrap gap-2">
                  <button
                    v-for="venue in INDOOR_VENUES"
                    :key="venue.id"
                    type="button"
                    class="rounded-full border px-3 py-1.5 text-xs font-medium transition"
                    :class="filters.venueIds.includes(venue.id)
                      ? 'border-teal-500 bg-teal-50 text-teal-700'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'"
                    @click="toggleVenue(venue.id)"
                  >
                    {{ venue.name }}
                  </button>
                </div>
              </div>
              <div>
                <p class="mb-2 text-xs font-medium text-gray-500">室外場地</p>
                <div class="flex flex-wrap gap-2">
                  <button
                    v-for="venue in OUTDOOR_VENUES"
                    :key="venue.id"
                    type="button"
                    class="rounded-full border px-3 py-1.5 text-xs font-medium transition"
                    :class="filters.venueIds.includes(venue.id)
                      ? 'border-teal-500 bg-teal-50 text-teal-700'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'"
                    @click="toggleVenue(venue.id)"
                  >
                    {{ venue.name }}
                  </button>
                </div>
              </div>
            </div>
          </fieldset>

          <div class="grid gap-4 lg:grid-cols-3">
            <fieldset v-for="stage in filterStages" :key="stage.key" class="rounded-lg bg-gray-50 p-3">
              <legend class="px-1 text-sm font-medium text-gray-700">{{ stage.label }}</legend>
              <DateRangePicker
                class="mt-2"
                :model-value="{ start: filters[stage.startKey], end: filters[stage.endKey] }"
                @update:model-value="updateFilterRange(stage.startKey, stage.endKey, $event)"
              />
            </fieldset>
          </div>

          <div class="flex justify-end">
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              :disabled="activeFilterCount === 0"
              @click="clearFilters"
            >
              <LucideRotateCcw class="h-4 w-4" />
              清除條件
            </button>
          </div>
        </div>
      </Transition>
    </section>

    <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div class="flex items-center justify-between gap-4 border-b border-gray-100 px-5 py-4">
        <div>
          <h2 class="font-semibold text-gray-900">活動單位申請列表</h2>
          <p class="mt-0.5 text-xs text-gray-500">共 {{ filteredApplications.length }} 筆符合條件</p>
        </div>
        <button
          type="button"
          class="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50"
          @click="refreshApplications()"
        >
          重新整理
        </button>
      </div>

      <div v-if="applicationStatus === 'pending'" class="flex items-center justify-center gap-2 py-14 text-sm text-gray-500">
        <LucideLoader2 class="h-5 w-5 animate-spin text-teal-700" />
        載入申請列表中
      </div>
      <div v-else-if="applicationError" class="px-5 py-12 text-center">
        <LucideCircleAlert class="mx-auto h-8 w-8 text-red-400" />
        <p class="mt-3 text-sm text-gray-600">申請列表載入失敗</p>
      </div>
      <div v-else-if="filteredApplications.length === 0" class="px-5 py-12 text-center">
        <LucideSearchX class="mx-auto h-9 w-9 text-gray-300" />
        <p class="mt-3 text-sm text-gray-500">查無符合條件的活動單位申請</p>
      </div>

      <div v-else class="divide-y divide-gray-100 md:hidden">
        <button
          v-for="application in filteredApplications"
          :key="application.id"
          type="button"
          class="block w-full px-5 py-4 text-left transition hover:bg-gray-50"
          :class="selectedApplication?.id === application.id ? 'bg-teal-50/60' : ''"
          @click="openDoorAccess(application)"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="break-words font-semibold text-gray-900">{{ application.basicInfo?.activityName || '未命名活動' }}</p>
              <p class="mt-1 break-words text-sm text-gray-500">{{ application.basicInfo?.organizationName || '未填申請單位' }}</p>
            </div>
            <span class="shrink-0 rounded-full px-2 py-1 text-xs font-medium" :class="statusClasses[application.status] || statusClasses.draft">
              {{ statusLabels[application.status] || application.status }}
            </span>
          </div>
          <div class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
            <span>#{{ application.id }}</span>
            <span>{{ activityPeriod(application) }}</span>
            <span>{{ (application.basicInfo?.venueIds ?? []).map(venueName).join('、') || '未選場地' }}</span>
          </div>
          <span class="mt-3 inline-flex items-center gap-1 text-xs font-medium text-teal-700">
            查看開關門紀錄 <LucideArrowRight class="h-3.5 w-3.5" />
          </span>
        </button>
      </div>

      <div v-if="filteredApplications.length > 0" class="hidden overflow-x-auto md:block">
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-5 py-3 text-left text-xs font-medium text-gray-500">活動／申請單位</th>
              <th class="px-5 py-3 text-left text-xs font-medium text-gray-500">場地</th>
              <th class="px-5 py-3 text-left text-xs font-medium text-gray-500">活動期間</th>
              <th class="px-5 py-3 text-left text-xs font-medium text-gray-500">狀態</th>
              <th class="px-5 py-3 text-right text-xs font-medium text-gray-500">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr
              v-for="application in filteredApplications"
              :key="application.id"
              class="cursor-pointer transition hover:bg-gray-50"
              :class="selectedApplication?.id === application.id ? 'bg-teal-50/60' : ''"
              @click="openDoorAccess(application)"
            >
              <td class="px-5 py-4">
                <p class="font-medium text-gray-900">{{ application.basicInfo?.activityName || '未命名活動' }}</p>
                <p class="mt-0.5 text-xs text-gray-500">{{ application.basicInfo?.organizationName || '未填申請單位' }} · #{{ application.id }}</p>
              </td>
              <td class="max-w-xs px-5 py-4 text-sm text-gray-600">
                {{ (application.basicInfo?.venueIds ?? []).map(venueName).join('、') || '—' }}
              </td>
              <td class="whitespace-nowrap px-5 py-4 text-sm text-gray-600">{{ activityPeriod(application) }}</td>
              <td class="px-5 py-4">
                <span class="rounded-full px-2 py-1 text-xs font-medium" :class="statusClasses[application.status] || statusClasses.draft">
                  {{ statusLabels[application.status] || application.status }}
                </span>
              </td>
              <td class="px-5 py-4 text-right">
                <span class="inline-flex items-center gap-1 text-xs font-medium text-teal-700">
                  查看紀錄 <LucideArrowRight class="h-3.5 w-3.5" />
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section
      v-if="selectedApplication"
      ref="detailSection"
      class="scroll-mt-20 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
    >
      <div class="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-6">
        <div class="flex min-w-0 items-center gap-3">
          <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
            <LucideDoorOpen class="h-5 w-5" />
          </span>
          <div class="min-w-0">
            <h2 class="truncate font-semibold text-gray-900">{{ selectedApplication.basicInfo?.activityName || '未命名活動' }}</h2>
            <p class="mt-0.5 truncate text-xs text-gray-500">{{ selectedApplication.basicInfo?.organizationName }} · 開關門紀錄</p>
          </div>
        </div>
        <button
          type="button"
          class="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
          @click="closeDoorAccess"
        >
          <LucideX class="h-4 w-4" /> 收合紀錄
        </button>
      </div>

      <div v-if="detailStatus === 'pending'" class="flex items-center justify-center gap-2 py-16 text-sm text-gray-500">
        <LucideLoader2 class="h-5 w-5 animate-spin text-teal-700" />
        載入開關門紀錄中
      </div>
      <div v-else-if="detailStatus === 'error'" class="px-5 py-12 text-center">
        <LucideCircleAlert class="mx-auto h-8 w-8 text-red-400" />
        <p class="mt-3 text-sm text-gray-600">{{ detailError }}</p>
        <button
          type="button"
          class="mt-3 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
          @click="openDoorAccess(selectedApplication)"
        >
          重新載入
        </button>
      </div>

      <template v-else-if="doorAccessData">
        <dl class="grid grid-cols-3 divide-x divide-gray-100 border-b border-gray-100 bg-gray-50/70">
          <div class="px-3 py-4 text-center sm:px-5">
            <dt class="text-xs text-gray-500">申請日期數</dt>
            <dd class="mt-1 text-xl font-bold text-gray-900">{{ detailRows.length }}</dd>
          </div>
          <div class="px-3 py-4 text-center sm:px-5">
            <dt class="text-xs text-gray-500">已登錄</dt>
            <dd class="mt-1 text-xl font-bold text-emerald-700">{{ recordedRowCount }}</dd>
          </div>
          <div class="px-3 py-4 text-center sm:px-5">
            <dt class="text-xs text-gray-500">時間異常</dt>
            <dd class="mt-1 text-xl font-bold" :class="mismatchRowCount ? 'text-red-600' : 'text-gray-900'">{{ mismatchRowCount }}</dd>
          </div>
        </dl>

        <div v-if="doorAccessData.venues.length === 0" class="px-5 py-12 text-center text-sm text-gray-500">
          此活動尚無場地開關門資料
        </div>

        <div v-else class="divide-y divide-gray-100">
          <article v-for="venue in doorAccessData.venues" :key="venue.venueId" class="px-4 py-5 sm:px-5 lg:px-6">
            <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div class="flex items-center gap-2">
                  <LucideMapPin class="h-4 w-4 text-teal-700" />
                  <h3 class="font-semibold text-gray-900">{{ venue.venueName }}</h3>
                </div>
                <p class="mt-1 text-xs text-gray-500">{{ formatRange(venue.periodStart, venue.periodEnd) }}</p>
              </div>
              <span class="text-xs text-gray-400">共 {{ venue.rows.length }} 日</span>
            </div>

            <div class="mt-4 space-y-3 md:hidden">
              <div v-for="row in venue.rows" :key="`${venue.venueId}-${row.date}`" class="rounded-lg bg-gray-50 p-4">
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <p class="text-sm font-semibold text-gray-900">{{ formatDate(row.date) }}（{{ row.weekday }}）</p>
                    <p class="mt-1 text-xs text-gray-500">{{ formatDoorAccessStageLabel(row.stageLabel) }}<span v-if="row.isExtra"> · 額外日期</span></p>
                  </div>
                  <span class="shrink-0 rounded-full px-2 py-1 text-xs font-medium" :class="rowStatus(row).className">
                    {{ rowStatus(row).label }}
                  </span>
                </div>
                <dl class="mt-3 grid grid-cols-3 gap-3 border-t border-gray-200 pt-3 text-sm">
                  <div>
                    <dt class="text-xs text-gray-500">申請時段</dt>
                    <dd class="mt-1 text-gray-700">{{ row.scheduledEntryTime }}－{{ row.scheduledExitTime }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-gray-500">實際開門</dt>
                    <dd class="mt-1 font-medium text-gray-900">{{ row.actualEntryTime || '—' }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-gray-500">實際關門</dt>
                    <dd class="mt-1 font-medium text-gray-900">{{ row.actualExitTime || '—' }}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <div class="mt-4 hidden overflow-x-auto rounded-lg border border-gray-200 md:block">
              <table class="min-w-full divide-y divide-gray-200">
                <thead class="bg-gray-50">
                  <tr>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">日期</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">類型</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">申請時段</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">實際開門</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">實際關門</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">狀態</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                  <tr v-for="row in venue.rows" :key="`${venue.venueId}-${row.date}`">
                    <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-900">{{ formatDate(row.date) }}（{{ row.weekday }}）</td>
                    <td class="px-4 py-3 text-sm text-gray-600">{{ formatDoorAccessStageLabel(row.stageLabel) }}<span v-if="row.isExtra" class="text-xs text-gray-400">（額外）</span></td>
                    <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-600">{{ row.scheduledEntryTime }}－{{ row.scheduledExitTime }}</td>
                    <td class="whitespace-nowrap px-4 py-3 text-sm font-medium" :class="isOutsideScheduledTime(row) ? 'text-red-600' : 'text-gray-900'">{{ row.actualEntryTime || '—' }}</td>
                    <td class="whitespace-nowrap px-4 py-3 text-sm font-medium" :class="isOutsideScheduledTime(row) ? 'text-red-600' : 'text-gray-900'">{{ row.actualExitTime || '—' }}</td>
                    <td class="px-4 py-3">
                      <span class="rounded-full px-2 py-1 text-xs font-medium" :class="rowStatus(row).className">{{ rowStatus(row).label }}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>
        </div>
      </template>
    </section>
  </div>
</template>
