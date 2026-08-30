<script setup lang="ts">
import { getVenueById } from '~~/shared/constants/venues'
import MonthPickerModal from '~/components/admin/MonthPickerModal.vue'

definePageMeta({ layout: 'admin' })

type PeriodType = 'month' | 'year'
type VenueCategory = 'all' | 'indoor' | 'outdoor'

interface VenueUtilizationItem {
  venueId: string
  venueName: string
  usedDays: number
  availableDays: number
  totalDays: number
  utilizationRate: number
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
}

const now = new Date()
const periodType = ref<PeriodType>('month')
const selectedMonth = ref(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
const selectedYear = ref(now.getFullYear())
const monthPickerOpen = ref(false)
const category = ref<VenueCategory>('all')
const keyword = ref('')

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

const filteredVenues = computed(() => {
  const search = keyword.value.trim().toLocaleLowerCase()

  return (data.value?.venues ?? []).filter((venue) => {
    const venueCategory = getVenueById(venue.venueId)?.category
    if (category.value !== 'all' && venueCategory !== category.value) return false

    return !search || `${venue.venueName} ${venue.venueId}`.toLocaleLowerCase().includes(search)
  })
})

const averageRate = computed(() => {
  const venues = data.value?.venues ?? []
  if (venues.length === 0) return 0
  return venues.reduce((sum, venue) => sum + venue.utilizationRate, 0) / venues.length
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
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6">
    <section class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p class="text-sm font-medium text-teal-700">業務統計</p>
        <h1 class="mt-1 text-2xl font-bold text-gray-900">場地使用率</h1>
        <p class="mt-2 text-sm text-gray-500">
          以曆日為統計基準；進場、活動或撤場任一階段占用該日即計 1 天，同日重疊不重複計算。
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

    <section class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-end">
        <div>
          <label class="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-500">統計週期</label>
          <div class="inline-flex rounded-lg bg-gray-100 p-1">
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

        <div class="w-full lg:w-52">
          <label class="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-500">
            {{ periodType === 'month' ? '選擇月份' : '選擇年份' }}
          </label>
          <button
            v-if="periodType === 'month'"
            type="button"
            class="flex w-full items-center justify-between gap-3 rounded-lg border border-gray-300 bg-white px-3 py-2 text-left text-sm text-gray-800 outline-none hover:border-teal-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            aria-haspopup="dialog"
            :aria-expanded="monthPickerOpen"
            @click="monthPickerOpen = true"
          >
            <span class="flex items-center gap-2">
              <LucideCalendarMonths class="h-4 w-4 text-gray-400" />
              {{ selectedMonthLabel }}
            </span>
            <LucideChevronDown class="h-4 w-4 text-gray-400" />
          </button>
          <input
            v-else
            v-model.number="selectedYear"
            type="number"
            min="2000"
            max="2100"
            class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          >
        </div>

        <div class="w-full lg:w-44">
          <label class="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-500">場地類型</label>
          <select
            v-model="category"
            class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          >
            <option value="all">全部場地</option>
            <option value="indoor">室內場地</option>
            <option value="outdoor">戶外場地</option>
          </select>
        </div>

        <div class="relative w-full lg:ml-auto lg:max-w-xs">
          <label class="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-500">搜尋場地</label>
          <LucideSearch class="pointer-events-none absolute bottom-2.5 left-3 h-4 w-4 text-gray-400" />
          <input
            v-model="keyword"
            type="search"
            placeholder="輸入場地名稱"
            class="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          >
        </div>
      </div>
    </section>

    <div v-if="error" class="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      {{ errorMessage }}
    </div>

    <template v-else>
      <section class="grid gap-4 sm:grid-cols-3">
        <article class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-sm font-medium text-gray-500">全場地平均使用率</p>
            <span class="rounded-lg bg-teal-50 p-2 text-teal-700"><LucideTrendingUp class="h-5 w-5" /></span>
          </div>
          <p class="mt-3 text-3xl font-bold text-gray-900">{{ formatRate(averageRate) }}<span class="ml-1 text-base font-semibold text-gray-400">%</span></p>
          <p class="mt-1 text-xs text-gray-400">{{ periodLabel }}</p>
        </article>

        <article class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-sm font-medium text-gray-500">使用天數最高</p>
            <span class="rounded-lg bg-amber-50 p-2 text-amber-700"><LucideBarChart2 class="h-5 w-5" /></span>
          </div>
          <p class="mt-3 truncate text-xl font-bold text-gray-900">{{ highestVenue?.venueName ?? '—' }}</p>
          <p class="mt-1 text-xs text-gray-400">
            {{ highestVenue ? `${highestVenue.usedDays} 天・${formatRate(highestVenue.utilizationRate)}%` : '尚無資料' }}
          </p>
        </article>

        <article class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-sm font-medium text-gray-500">統計基準天數</p>
            <span class="rounded-lg bg-blue-50 p-2 text-blue-700"><LucideCalendarRange class="h-5 w-5" /></span>
          </div>
          <p class="mt-3 text-3xl font-bold text-gray-900">{{ data?.period.totalDays ?? '—' }}<span class="ml-1 text-base font-semibold text-gray-400">天</span></p>
          <p class="mt-1 text-xs text-gray-400">{{ periodLabel }}</p>
        </article>
      </section>

      <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div class="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h2 class="font-semibold text-gray-900">各場地使用率</h2>
            <p class="mt-0.5 text-xs text-gray-500">顯示 {{ filteredVenues.length }} 個場地</p>
          </div>
          <span v-if="status === 'pending'" class="inline-flex items-center gap-2 text-sm text-gray-500">
            <LucideLoaderCircle class="h-4 w-4 animate-spin" />載入中
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-100 text-sm">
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
