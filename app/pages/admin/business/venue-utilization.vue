<script setup lang="ts">
import { getVenueById } from '~~/shared/constants/venues'
import MonthPickerModal from '~/components/admin/MonthPickerModal.vue'

definePageMeta({ layout: 'admin' })

type PeriodType = 'month' | 'year'

interface VenueUtilizationItem {
  venueId: string
  venueName: string
  usedDays: number
  availableDays: number
  totalDays: number
  utilizationRate: number
}

interface VenueAreaUtilizationItem {
  areaId: string
  areaName: string
  venueCount: number
  usedVenueDays: number
  availableVenueDays: number
  totalVenueDays: number
  utilizationRate: number
  venues: VenueUtilizationItem[]
}

interface VenueUtilizationResponse {
  period: {
    type: PeriodType
    year: number
    month: number | null
    startDate: string
    endDate: string
    totalDays: number
  }
  venues: VenueUtilizationItem[]
  areas: VenueAreaUtilizationItem[]
}

const now = new Date()
const minYear = 2000
const maxYear = 2100
const periodType = ref<PeriodType>('month')
const selectedMonth = ref(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
const selectedYear = ref(now.getFullYear())
const monthPickerOpen = ref(false)
const keyword = ref('')
const areaChartMode = ref<'pie' | 'bar'>('bar')

const queryYear = computed(() => periodType.value === 'month'
  ? Number(selectedMonth.value.slice(0, 4))
  : selectedYear.value)
const queryMonth = computed(() => periodType.value === 'month'
  ? Number(selectedMonth.value.slice(5, 7))
  : undefined)
const requestQuery = computed(() => ({
  period: periodType.value,
  year: queryYear.value,
  month: queryMonth.value,
}))

const { data, status, error, refresh } = useFetch<VenueUtilizationResponse>(
  '/api/admin/business/venue-utilization',
  { query: requestQuery },
)

const isLoadingYear = computed(() => {
  const period = data.value?.period
  return periodType.value === 'year' && status.value === 'pending'
    && (period?.type !== 'year' || period.year !== selectedYear.value)
})

const filteredVenues = computed(() => {
  const search = keyword.value.trim().toLocaleLowerCase()

  return (data.value?.venues ?? []).filter(venue =>
    !search || `${venue.venueName} ${venue.venueId}`.toLocaleLowerCase().includes(search),
  )
})

const averageRate = computed(() => {
  const areas = data.value?.areas ?? []
  const totalVenueDays = areas.reduce((sum, area) => sum + area.totalVenueDays, 0)
  if (totalVenueDays === 0) return 0

  const usedVenueDays = areas.reduce((sum, area) => sum + area.usedVenueDays, 0)
  return (usedVenueDays / totalVenueDays) * 100
})

const highestVenue = computed(() => (data.value?.venues ?? []).reduce<VenueUtilizationItem | null>(
  (highest, venue) => !highest || venue.utilizationRate > highest.utilizationRate ? venue : highest,
  null,
))

const periodLabel = computed(() => {
  const period = data.value?.period
  if (!period) return ''
  return period.type === 'month'
    ? `${period.year} 年 ${period.month} 月`
    : `${period.year} 年`
})

const selectedMonthLabel = computed(() => {
  const [year, month] = selectedMonth.value.split('-').map(Number)
  return `${year} 年 ${month} 月`
})

const errorMessage = computed(() => {
  const cause = error.value as any
  return cause?.data?.message ?? cause?.message ?? '場地使用率載入失敗，請稍後再試。'
})

function setPeriodType(type: PeriodType) {
  periodType.value = type
}

function shiftYear(direction: -1 | 1) {
  selectedYear.value = Math.min(maxYear, Math.max(minYear, selectedYear.value + direction))
}

function applySelectedMonth(month: string) {
  selectedMonth.value = month
  monthPickerOpen.value = false
}

function categoryLabel(venueId: string) {
  return getVenueById(venueId)?.category === 'outdoor' ? '戶外' : '室內'
}

function formatRate(rate: number) {
  return rate.toLocaleString('zh-TW', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}

function formatNumber(value: number) {
  return value.toLocaleString('zh-TW')
}

function areaVenueNames(area: VenueAreaUtilizationItem) {
  return area.venues.map(venue => venue.venueName).join('、')
}
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-5">
    <section class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p class="text-sm font-medium text-teal-700">業務統計</p>
        <h1 class="mt-1 text-2xl font-bold text-gray-900">場地使用率</h1>
        <p class="mt-2 text-sm text-gray-500">
          同一場地同日只計一次。除夕休園日自使用天數及統計基準天數扣除。
        </p>
      </div>
      <button
        type="button"
        class="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
        :disabled="status === 'pending'"
        @click="refresh()"
      >
        <LucideRefreshCw class="h-4 w-4" :class="status === 'pending' ? 'animate-spin' : ''" />
        重新整理
      </button>
    </section>

    <section class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div>
          <p class="mb-2 flex min-h-6 items-center text-xs font-semibold uppercase tracking-wide text-gray-500">
            統計週期
          </p>
          <div class="flex h-11 w-fit rounded-lg bg-gray-100 p-1">
            <button
              type="button"
              class="rounded-md px-4 py-2 text-sm font-medium transition"
              :class="periodType === 'month' ? 'bg-white text-teal-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'"
              @click="setPeriodType('month')"
            >
              月使用率
            </button>
            <button
              type="button"
              class="rounded-md px-4 py-2 text-sm font-medium transition"
              :class="periodType === 'year' ? 'bg-white text-teal-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'"
              @click="setPeriodType('year')"
            >
              年使用率
            </button>
          </div>
        </div>

        <div v-if="periodType === 'month'" class="w-full sm:w-52">
          <p class="mb-2 flex min-h-6 items-center text-xs font-semibold uppercase tracking-wide text-gray-500">
            選擇月份
          </p>
          <button
            type="button"
            class="flex h-11 w-full items-center justify-between gap-3 rounded-lg border border-gray-300 bg-white px-3 py-2 text-left text-sm text-gray-800 outline-none hover:border-teal-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            aria-haspopup="dialog"
            :aria-expanded="monthPickerOpen"
            @click="monthPickerOpen = true"
          >
            <span>{{ selectedMonthLabel }}</span>
            <LucideChevronDown class="h-4 w-4 text-gray-400" />
          </button>
        </div>

        <div v-else class="w-full sm:w-52" role="group" aria-labelledby="venue-utilization-year-label">
          <div class="mb-2 flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <label id="venue-utilization-year-label" for="venue-utilization-year" class="font-semibold text-gray-600">
              選擇年份
            </label>
            <button
              type="button"
              class="rounded px-1.5 py-1 font-semibold text-teal-700 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="selectedYear <= minYear"
              @click="shiftYear(-1)"
            >
              往前一年
            </button>
            <button
              type="button"
              class="rounded px-1.5 py-1 font-semibold text-teal-700 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="selectedYear >= maxYear"
              @click="shiftYear(1)"
            >
              往後一年
            </button>
          </div>
          <input
            id="venue-utilization-year"
            type="text"
            :value="selectedYear"
            disabled
            class="block h-11 w-full rounded-lg border border-gray-300 bg-gray-100 px-3 py-2 text-sm tabular-nums text-gray-600"
          >
        </div>

      </div>
    </section>

    <div v-if="error" class="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      {{ errorMessage }}
    </div>

    <div
      v-else-if="isLoadingYear"
      class="flex min-h-40 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-500 shadow-sm"
      role="status"
    >
      <LucideLoaderCircle class="h-4 w-4 animate-spin" aria-hidden="true" />
      正在載入 {{ selectedYear }} 年的場地使用率…
    </div>

    <template v-else>
      <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div class="grid divide-y divide-gray-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <article class="p-5">
            <div class="flex items-center justify-between">
              <p class="text-sm font-medium text-gray-500">全場地整體使用率</p>
              <span class="rounded-lg bg-teal-50 p-2 text-teal-700"><LucideTrendingUp class="h-5 w-5" /></span>
            </div>
            <p class="mt-2 text-2xl font-bold text-gray-900">{{ formatRate(averageRate) }}<span class="ml-1 text-base font-semibold text-gray-400">%</span></p>
            <p class="mt-1 text-xs text-gray-400">{{ periodLabel }}</p>
          </article>

          <article class="p-5">
            <div class="flex items-center justify-between">
              <p class="text-sm font-medium text-gray-500">使用率最高場地</p>
              <span class="rounded-lg bg-amber-50 p-2 text-amber-700"><LucideBarChart2 class="h-5 w-5" /></span>
            </div>
            <p class="mt-2 truncate text-xl font-bold text-gray-900">{{ highestVenue?.venueName ?? '—' }}</p>
            <p class="mt-1 text-xs text-gray-400">
              {{ highestVenue ? `${highestVenue.usedDays} 天・${formatRate(highestVenue.utilizationRate)}%` : '尚無資料' }}
            </p>
          </article>

          <article class="p-5">
            <div class="flex items-center justify-between">
              <p class="text-sm font-medium text-gray-500">統計區間開園天數</p>
              <span class="rounded-lg bg-blue-50 p-2 text-blue-700"><LucideCalendarRange class="h-5 w-5" /></span>
            </div>
            <p class="mt-2 text-2xl font-bold text-gray-900">{{ data?.period.totalDays ?? '—' }}<span class="ml-1 text-base font-semibold text-gray-400">天</span></p>
            <p class="mt-1 text-xs text-gray-400">{{ periodLabel }}</p>
          </article>
        </div>
      </section>

      <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div class="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 class="font-semibold text-gray-900">
              {{ areaChartMode === 'pie' ? '各區使用場地日占比' : '各區場地使用率' }}
            </h2>
            <p class="mt-0.5 text-xs text-gray-500">
              {{ areaChartMode === 'pie'
                ? '比較各區占本期全部已使用場地日的比例'
                : `以實體場地容量日計算，共 ${data?.areas.length ?? 0} 個區域` }}
            </p>
          </div>

          <div class="inline-flex w-fit rounded-lg bg-gray-100 p-1" role="group" aria-label="圖表顯示方式">
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition"
              :class="areaChartMode === 'pie' ? 'bg-white text-teal-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'"
              :aria-pressed="areaChartMode === 'pie'"
              title="顯示圓餅圖"
              @click="areaChartMode = 'pie'"
            >
              <LucidePieChart class="h-4 w-4" />
              圓餅圖
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition"
              :class="areaChartMode === 'bar' ? 'bg-white text-teal-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'"
              :aria-pressed="areaChartMode === 'bar'"
              title="顯示柱狀圖"
              @click="areaChartMode = 'bar'"
            >
              <LucideBarChart2 class="h-4 w-4" />
              柱狀圖
            </button>
          </div>
        </div>

        <div class="p-5">
          <div v-if="status === 'pending' && !data" class="flex min-h-52 items-center justify-center text-sm text-gray-500">
            <LucideLoaderCircle class="mr-2 h-4 w-4 animate-spin" />
            載入區域統計中
          </div>
          <VenueAreaUtilizationChart
            v-else
            :areas="data?.areas ?? []"
            :mode="areaChartMode"
          />
        </div>

        <div class="overflow-x-auto border-t border-gray-100">
          <table class="min-w-[52rem] divide-y divide-gray-100 text-sm">
            <thead class="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
              <tr>
                <th class="px-5 py-3">區域</th>
                <th class="px-5 py-3 text-right">總容量</th>
                <th class="px-5 py-3 text-right">使用量</th>
                <th class="min-w-64 px-5 py-3">使用率</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="area in data?.areas ?? []" :key="area.areaId" class="align-top hover:bg-gray-50/70">
                <td class="w-[40%] px-5 py-4">
                  <details class="group">
                    <summary class="flex cursor-pointer list-none items-center gap-3 text-left">
                      <div class="min-w-0 flex-1">
                        <p class="font-medium text-gray-900">{{ area.areaName }}</p>
                        <p class="mt-0.5 text-xs text-gray-400">{{ area.venueCount }} 個實體場地</p>
                      </div>
                      <LucideChevronDown class="h-4 w-4 shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
                    </summary>
                    <p class="mt-3 max-w-xl border-l-2 border-gray-200 pl-3 text-xs leading-5 text-gray-500">
                      {{ areaVenueNames(area) }}
                    </p>
                  </details>
                </td>
                <td class="whitespace-nowrap px-5 py-4 text-right tabular-nums">
                  <p class="font-medium text-gray-800">{{ formatNumber(area.totalVenueDays) }}</p>
                  <p class="mt-0.5 text-xs text-gray-400">場地日</p>
                </td>
                <td class="whitespace-nowrap px-5 py-4 text-right tabular-nums">
                  <p class="font-semibold text-gray-800">{{ formatNumber(area.usedVenueDays) }}</p>
                  <p class="mt-0.5 text-xs text-gray-400">未使用 {{ formatNumber(area.availableVenueDays) }} 場地日</p>
                </td>
                <td class="px-5 py-4">
                  <div class="flex items-center gap-3">
                    <div class="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                      <div
                        class="h-full rounded-full bg-teal-600 transition-[width] duration-300"
                        :style="{ width: `${Math.min(area.utilizationRate, 100)}%` }"
                      />
                    </div>
                    <span class="w-16 text-right font-semibold tabular-nums text-teal-700">
                      {{ formatRate(area.utilizationRate) }}%
                    </span>
                  </div>
                </td>
              </tr>
              <tr v-if="status !== 'pending' && (data?.areas.length ?? 0) === 0">
                <td colspan="4" class="px-5 py-10 text-center text-gray-500">尚無區域使用率資料</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div class="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 class="font-semibold text-gray-900">各場地使用率</h2>
            <p class="mt-0.5 text-xs text-gray-500">顯示 {{ filteredVenues.length }} 個場地</p>
          </div>
          <div class="flex w-full items-center gap-3 sm:w-auto">
            <span v-if="status === 'pending'" class="inline-flex shrink-0 items-center gap-2 text-sm text-gray-500">
              <LucideLoaderCircle class="h-4 w-4 animate-spin" />載入中
            </span>
            <div class="relative w-full sm:w-72">
              <label for="venue-utilization-search" class="sr-only">搜尋場地</label>
              <LucideSearch class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                id="venue-utilization-search"
                v-model="keyword"
                type="search"
                placeholder="搜尋場地名稱"
                class="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              >
            </div>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="min-w-[44rem] divide-y divide-gray-100 text-sm">
            <thead class="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
              <tr>
                <th class="px-5 py-3">場地</th>
                <th class="px-5 py-3 text-right">使用天數</th>
                <th class="px-5 py-3 text-right">未使用天數</th>
                <th class="min-w-60 px-5 py-3">使用率</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="venue in filteredVenues" :key="venue.venueId" class="hover:bg-gray-50/70">
                <td class="px-5 py-4">
                  <p class="font-medium text-gray-900">{{ venue.venueName }}</p>
                  <p class="mt-0.5 text-xs text-gray-400">{{ categoryLabel(venue.venueId) }}</p>
                </td>
                <td class="px-5 py-4 text-right font-semibold text-gray-800">{{ venue.usedDays }} 天</td>
                <td class="px-5 py-4 text-right text-gray-500">{{ venue.availableDays }} 天</td>
                <td class="px-5 py-4">
                  <div class="flex items-center gap-3">
                    <div class="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                      <div
                        class="h-full rounded-full bg-teal-600 transition-all duration-300"
                        :style="{ width: `${Math.min(venue.utilizationRate, 100)}%` }"
                      />
                    </div>
                    <span class="w-16 text-right font-semibold tabular-nums text-teal-700">{{ formatRate(venue.utilizationRate) }}%</span>
                  </div>
                </td>
              </tr>
              <tr v-if="status !== 'pending' && filteredVenues.length === 0">
                <td colspan="4" class="px-5 py-12 text-center text-gray-500">找不到符合條件的場地。</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <MonthPickerModal
      :open="monthPickerOpen"
      :initial-month="selectedMonth"
      @close="monthPickerOpen = false"
      @apply="applySelectedMonth"
    />
  </div>
</template>
