<script setup lang="ts">
import { INDOOR_VENUES, OUTDOOR_VENUES, VENUES } from '~~/shared/constants/venues'
import ActivityTimeSummary from '~/components/admin/ActivityTimeSummary.vue'
import DateRangePicker from '~/components/form/DateRangePicker.vue'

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
    venueApplicationDates?: VenueApplicationDates[] | VenueApplicationDates | null
    moveInStartDate?: string | null
    moveInEndDate?: string | null
    activityStartDate?: string | null
    activityEndDate?: string | null
    moveOutStartDate?: string | null
    moveOutEndDate?: string | null
  } | null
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

const selectedApplicationId = ref<string | null>(null)
const selectedApplication = computed(() => applications.value.find(application => application.id === selectedApplicationId.value))
const detailSection = ref<HTMLElement | null>(null)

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

function venueName(venueId: string) {
  return VENUES.find(venue => venue.id === venueId)?.name ?? venueId
}

function applicationVenueDates(application: ApplicationItem): VenueApplicationDates[] {
  const basicInfo = application.basicInfo
  const stored = basicInfo?.venueApplicationDates
  if (Array.isArray(stored) && stored.length > 0) return stored
  if (stored && !Array.isArray(stored)) return [stored]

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

async function openDoorAccess(application: ApplicationItem) {
  selectedApplicationId.value = application.id

  await nextTick()
  detailSection.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function closeDoorAccess() {
  selectedApplicationId.value = null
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
        <article
          v-for="application in filteredApplications"
          :key="application.id"
          class="block w-full px-5 py-4 text-left"
          :class="selectedApplication?.id === application.id ? 'bg-teal-50/60' : ''"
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
            <span>{{ (application.basicInfo?.venueIds ?? []).map(venueName).join('、') || '未選場地' }}</span>
          </div>
          <div class="mt-3 space-y-1">
            <p class="text-xs text-gray-500">活動時間</p>
            <ActivityTimeSummary :basic-info="application.basicInfo" />
          </div>
          <button type="button" class="mt-3 inline-flex items-center gap-1 rounded-md py-1 text-xs font-medium text-teal-700 hover:text-teal-900" @click="openDoorAccess(application)">
            查看開關門紀錄 <LucideArrowRight class="h-3.5 w-3.5" />
          </button>
        </article>
      </div>

      <div v-if="filteredApplications.length > 0" class="hidden overflow-x-auto md:block">
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-5 py-3 text-left text-xs font-medium text-gray-500">活動／申請單位</th>
              <th class="px-5 py-3 text-left text-xs font-medium text-gray-500">場地</th>
              <th class="min-w-60 px-5 py-3 text-left text-xs font-medium text-gray-500">活動時間</th>
              <th class="px-5 py-3 text-left text-xs font-medium whitespace-nowrap text-gray-500">狀態</th>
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
              <td class="px-5 py-4 text-sm text-gray-600">
                <ActivityTimeSummary :basic-info="application.basicInfo" />
              </td>
              <td class="px-5 py-4">
                <span class="rounded-full px-2 py-1 text-xs font-medium" :class="statusClasses[application.status] || statusClasses.draft">
                  {{ statusLabels[application.status] || application.status }}
                </span>
              </td>
              <td class="px-5 py-4 text-right">
                <button type="button" class="inline-flex items-center gap-1 rounded-md py-1 text-xs font-medium whitespace-nowrap text-teal-700 hover:text-teal-900" @click.stop="openDoorAccess(application)">
                  查看紀錄 <LucideArrowRight class="h-3.5 w-3.5" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-if="selectedApplication" ref="detailSection" class="scroll-mt-20">
      <DoorAccessManager
        :key="selectedApplication.id"
        :activity-id="selectedApplication.id"
        :application-periods="selectedApplication.basicInfo?.venueApplicationDates"
        base-path="/admin/business"
        @close="closeDoorAccess"
      />
    </section>
  </div>
</template>
