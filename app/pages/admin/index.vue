<script setup lang="ts">
import dayjs from 'dayjs'
import DashboardActivitySection from '~/components/admin/DashboardActivitySection.vue'

definePageMeta({
  layout: 'admin',
})

const { user } = useAuth()
const { can } = usePermission()
const userRoles = computed(() => user.value?.roles?.length
  ? user.value.roles
  : (user.value?.role ? [user.value.role] : []))
const isOperationsStaff = computed(() => userRoles.value.includes('operations_staff'))
const isOperationsManager = computed(() => userRoles.value.includes('operations_manager'))
const isVenueOps = computed(() => userRoles.value.includes('venue_ops'))
const isElectrical = computed(() => userRoles.value.includes('electrical'))
const showTodaySummary = computed(() => userRoles.value.length > 0)
const showAssignedActivities = computed(() => isOperationsManager.value || isOperationsStaff.value)
const showDailyDetails = computed(() =>
  userRoles.value.length > 0
  && (isOperationsManager.value || !isOperationsStaff.value),
)

interface DailyOverviewActivity {
  id: string
  activityName: string
  organizationName: string
}

interface DailyOverview {
  date: string
  activityCount: number
  venueCount: number
  venues: Record<string, DailyOverviewActivity[]>
}

interface VisitorCountRecord {
  id: string
  date: string
  totalCount: number
  notes: string | null
}

interface TodayHandoverResponse {
  groups: Array<{ id: string }>
}

interface PowerUsageReading {
  id: string
  date: string
  kwh: number
  degree: number
  notes: string | null
}

interface PondReading {
  id: string
  date: string
  waterLevel: number
  notes: string | null
}

const today = dayjs().format('YYYY-MM-DD')
const assignedDate = ref(today)
const dailyDate = ref(today)

const todayHandover = ref<TodayHandoverResponse | null>(null)
const handoverStatus = ref<'idle' | 'pending' | 'success' | 'error'>('idle')

async function loadTodayHandover() {
  if (!isVenueOps.value || handoverStatus.value === 'pending') return
  handoverStatus.value = 'pending'

  try {
    todayHandover.value = await $fetch<TodayHandoverResponse>('/api/admin/venue-ops/handover-items', {
      query: { startDate: today, endDate: today },
    })
    handoverStatus.value = 'success'
  } catch {
    handoverStatus.value = 'error'
  }
}

watch(isVenueOps, (allowed) => {
  if (allowed && handoverStatus.value === 'idle') void loadTodayHandover()
}, { immediate: true })

const todayHandoverCount = computed(() => todayHandover.value?.groups.length ?? 0)

const {
  data: todayOverview,
  status: todayStatus,
  error: todayError,
  refresh: refreshTodayOverview,
} = useFetch<DailyOverview>('/api/admin/daily', {
  key: 'admin-dashboard-today-overview',
  query: { date: today, scope: 'all', summaryOnly: 1 },
  immediate: false,
})

watch(showTodaySummary, (allowed) => {
  if (allowed && todayStatus.value === 'idle') void refreshTodayOverview()
}, { immediate: true })

const {
  data: dailyOverview,
  status: dailyStatus,
  error: dailyError,
  refresh: refreshDailyOverview,
} = useFetch<DailyOverview>('/api/admin/daily', {
  key: 'admin-dashboard-all-activities',
  query: computed(() => ({ date: dailyDate.value, scope: 'all' })),
  watch: [dailyDate],
  immediate: false,
})

watch(showDailyDetails, (allowed) => {
  if (allowed && dailyStatus.value === 'idle') void refreshDailyOverview()
}, { immediate: true })

const {
  data: assignedOverview,
  status: assignedStatus,
  error: assignedError,
  refresh: refreshAssignedOverview,
} = useFetch<DailyOverview>('/api/admin/daily', {
  key: 'admin-dashboard-assigned-activities',
  query: computed(() => ({ date: assignedDate.value, scope: 'assigned' })),
  watch: [assignedDate],
  immediate: false,
})

watch(showAssignedActivities, (allowed) => {
  if (allowed && assignedStatus.value === 'idle') void refreshAssignedOverview()
}, { immediate: true })

const todayActivityCount = computed(() => todayOverview.value?.activityCount ?? 0)
const todayVenueCount = computed(() => todayOverview.value?.venueCount ?? 0)

const recentVisitorQuery = {
  startDate: dayjs(today).subtract(3, 'day').format('YYYY-MM-DD'),
  endDate: dayjs(today).subtract(1, 'day').format('YYYY-MM-DD'),
}

const {
  data: recentVisitorRecords,
  status: visitorStatus,
  error: visitorError,
  refresh: refreshVisitorCounts,
} = useFetch<VisitorCountRecord[]>('/api/admin/visitor-count', {
  query: recentVisitorQuery,
  default: () => [],
})

const recentVisitorDays = computed(() => {
  const recordsByDate = new Map(recentVisitorRecords.value.map(record => [record.date, record]))

  return Array.from({ length: 3 }, (_, index) => {
    const date = dayjs(today).subtract(3 - index, 'day')
    return {
      date: date.format('YYYY-MM-DD'),
      dateLabel: date.format('MM/DD'),
      weekdayLabel: `週${['日', '一', '二', '三', '四', '五', '六'][date.day()]}`,
      record: recordsByDate.get(date.format('YYYY-MM-DD')),
    }
  })
})

const recentVisitorRangeLabel = computed(() =>
  `${recentVisitorQuery.startDate.replaceAll('-', '/')}－${recentVisitorQuery.endDate.replaceAll('-', '/')}`,
)

const recentElectricalQuery = {
  startDate: dayjs(today).subtract(2, 'day').format('YYYY-MM-DD'),
  endDate: today,
}

const {
  data: recentPowerUsage,
  status: powerUsageStatus,
  error: powerUsageError,
  refresh: refreshPowerUsage,
} = useFetch<PowerUsageReading[]>('/api/admin/electrical/power-usage', {
  query: recentElectricalQuery,
  default: () => [],
  immediate: false,
})

const {
  data: recentPondReadings,
  status: pondStatus,
  error: pondError,
  refresh: refreshPondReadings,
} = useFetch<PondReading[]>('/api/admin/electrical/pond', {
  query: recentElectricalQuery,
  default: () => [],
  immediate: false,
})

watch(isElectrical, (allowed) => {
  if (!allowed) return
  if (powerUsageStatus.value === 'idle') void refreshPowerUsage()
  if (pondStatus.value === 'idle') void refreshPondReadings()
}, { immediate: true })

const recentElectricalRangeLabel = computed(() =>
  `${recentElectricalQuery.startDate.replaceAll('-', '/')}－${recentElectricalQuery.endDate.replaceAll('-', '/')}`,
)

const recentElectricalDays = computed(() => {
  const powerByDate = new Map(recentPowerUsage.value.map(record => [record.date, record]))
  const pondByDate = new Map(recentPondReadings.value.map(record => [record.date, record]))

  return Array.from({ length: 3 }, (_, index) => {
    const date = dayjs(today).subtract(2 - index, 'day')
    const dateKey = date.format('YYYY-MM-DD')
    return {
      date: dateKey,
      dateLabel: date.format('MM/DD'),
      weekdayLabel: `週${['日', '一', '二', '三', '四', '五', '六'][date.day()]}`,
      power: powerByDate.get(dateKey),
      pond: pondByDate.get(dateKey),
    }
  })
})

function formatCount(value: number) {
  return new Intl.NumberFormat('zh-TW').format(value)
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">
        {{ user?.name }}，您好
      </h1>
      <p class="mt-1 text-sm text-gray-500">後臺總覽與園區每日活動</p>
    </div>

    <div class="mb-6 grid gap-6 lg:grid-cols-2">
      <div v-if="showTodaySummary || isVenueOps" class="grid gap-4 sm:grid-cols-2">
        <section
          v-if="showTodaySummary"
          class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
          :class="{ 'sm:col-span-2': !isVenueOps }"
        >
          <div class="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
            <span class="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <LucideCalendarDays class="h-5 w-5" />
            </span>
            <div>
              <h2 class="font-semibold text-gray-900">今日活動</h2>
              <p class="mt-0.5 text-xs text-gray-500">今日園區所有活動摘要</p>
            </div>
          </div>

          <div v-if="todayStatus === 'pending' || todayStatus === 'idle'" class="flex items-center justify-center gap-2 px-5 py-9 text-sm text-gray-500">
            <LucideLoader2 class="h-5 w-5 animate-spin text-teal-700" />
            載入中
          </div>
          <div v-else-if="todayError" class="px-5 py-6 text-center">
            <p class="text-sm text-gray-500">今日活動載入失敗</p>
            <button
              type="button"
              class="mt-2 text-xs font-medium text-teal-700 hover:text-teal-800"
              @click="refreshTodayOverview()"
            >
              重新載入
            </button>
          </div>
          <dl v-else class="grid grid-cols-2 divide-x divide-gray-100 px-2 py-5">
            <div class="px-3 text-center">
              <dt class="text-xs text-gray-500">活動數</dt>
              <dd class="mt-1 text-2xl font-bold text-gray-900">{{ todayActivityCount }}</dd>
            </div>
            <div class="px-3 text-center">
              <dt class="text-xs text-gray-500">使用場地</dt>
              <dd class="mt-1 text-2xl font-bold text-gray-900">{{ todayVenueCount }}</dd>
            </div>
          </dl>
        </section>

        <NuxtLink
          v-if="isVenueOps"
          :to="{ path: '/admin/venue-ops/handover-items', query: { date: today } }"
          class="group overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition hover:border-amber-200 hover:shadow-md"
          :class="{ 'sm:col-span-2': !showTodaySummary }"
        >
          <div class="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
            <span class="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <LucideClipboardList class="h-5 w-5" />
            </span>
            <div>
              <h2 class="font-semibold text-gray-900">今日交接事項</h2>
              <p class="mt-0.5 text-xs text-gray-500">點擊查看今日交接內容</p>
            </div>
          </div>
          <div class="px-5 py-5">
            <div v-if="handoverStatus === 'pending'" class="flex items-center gap-2 text-sm text-gray-500">
              <LucideLoader2 class="h-5 w-5 animate-spin text-amber-600" />
              載入中
            </div>
            <template v-else>
              <p class="text-3xl font-bold" :class="handoverStatus === 'error' ? 'text-gray-300' : 'text-gray-900'">
                {{ handoverStatus === 'error' ? '—' : todayHandoverCount }}
              </p>
              <div class="mt-2 flex items-center justify-between gap-3 text-xs">
                <span :class="handoverStatus === 'error' ? 'text-red-500' : 'text-gray-500'">
                  {{ handoverStatus === 'error' ? '目前無法取得數量' : '筆交接事項' }}
                </span>
                <span class="inline-flex items-center gap-1 font-medium text-amber-700 group-hover:text-amber-800">
                  前往查看
                  <LucideArrowRight class="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </template>
          </div>
        </NuxtLink>
      </div>

      <section
        class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
        :class="{ 'lg:col-start-2': !showTodaySummary && !isVenueOps }"
      >
        <div class="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 lg:px-6">
          <div class="flex items-center gap-3">
            <div class="rounded-lg bg-sky-50 p-2">
              <LucideChartNoAxesColumnIncreasing class="h-5 w-5 text-sky-700" />
            </div>
            <div>
              <h2 class="font-semibold text-gray-900">近三日人流統計</h2>
              <p class="mt-0.5 text-xs text-gray-500">{{ recentVisitorRangeLabel }}（不含今日）</p>
            </div>
          </div>
          <NuxtLink
            v-if="can('read', 'visitor-count')"
            to="/admin/visitor-count"
            class="shrink-0 text-xs font-medium text-teal-700 hover:text-teal-800"
          >
            完整統計
          </NuxtLink>
        </div>

        <div v-if="visitorStatus === 'pending'" class="flex items-center justify-center gap-2 px-6 py-10 text-sm text-gray-500">
          <LucideLoader2 class="h-5 w-5 animate-spin text-teal-700" />
          載入人流資料中
        </div>

        <div v-else-if="visitorError" class="px-5 py-8 text-center lg:px-6">
          <p class="text-sm font-medium text-gray-700">人流統計載入失敗</p>
          <button
            type="button"
            class="mt-2 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
            @click="refreshVisitorCounts()"
          >
            重新載入
          </button>
        </div>

        <div v-else class="grid grid-cols-3 divide-x divide-gray-100">
          <article
            v-for="day in recentVisitorDays"
            :key="day.date"
            class="min-w-0 px-3 py-5 text-center sm:px-5 lg:py-6"
          >
            <p class="text-xs font-medium text-gray-500">{{ day.weekdayLabel }} {{ day.dateLabel }}</p>
            <template v-if="day.record">
              <p class="mt-2 truncate text-xl font-bold text-gray-900 sm:text-2xl">{{ formatCount(day.record.totalCount) }}</p>
              <p class="mt-0.5 text-[11px] text-gray-400">人次</p>
            </template>
            <template v-else>
              <p class="mt-2 text-xl font-bold text-gray-300 sm:text-2xl">—</p>
              <p class="mt-0.5 text-[11px] text-gray-400">尚無紀錄</p>
            </template>
          </article>
        </div>
      </section>
    </div>

    <div v-if="isElectrical" class="mb-6 grid gap-6 lg:grid-cols-2">
      <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div class="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 lg:px-6">
          <div class="flex items-center gap-3">
            <div class="rounded-lg bg-amber-50 p-2">
              <LucideZap class="h-5 w-5 text-amber-700" />
            </div>
            <div>
              <h2 class="font-semibold text-gray-900">近三日用電紀錄</h2>
              <p class="mt-0.5 text-xs text-gray-500">{{ recentElectricalRangeLabel }}</p>
            </div>
          </div>
          <NuxtLink to="/admin/electrical/power-usage" class="shrink-0 text-xs font-medium text-teal-700 hover:text-teal-800">
            完整紀錄
          </NuxtLink>
        </div>

        <div v-if="powerUsageStatus === 'pending' || powerUsageStatus === 'idle'" class="flex items-center justify-center gap-2 px-6 py-10 text-sm text-gray-500">
          <LucideLoader2 class="h-5 w-5 animate-spin text-teal-700" />
          載入用電資料中
        </div>
        <div v-else-if="powerUsageError" class="px-5 py-8 text-center lg:px-6">
          <p class="text-sm font-medium text-gray-700">用電紀錄載入失敗</p>
          <button type="button" class="mt-2 text-xs font-medium text-teal-700 hover:text-teal-800" @click="refreshPowerUsage()">
            重新載入
          </button>
        </div>
        <div v-else class="grid grid-cols-3 divide-x divide-gray-100">
          <article v-for="day in recentElectricalDays" :key="day.date" class="min-w-0 px-3 py-5 text-center sm:px-5">
            <p class="text-xs font-medium text-gray-500">{{ day.weekdayLabel }} {{ day.dateLabel }}</p>
            <template v-if="day.power">
              <p class="mt-2 truncate text-xl font-bold text-gray-900">{{ formatCount(day.power.kwh) }}</p>
              <p class="mt-0.5 text-[11px] text-gray-400">KWH</p>
              <p class="mt-2 text-xs text-gray-500">度數 {{ formatCount(day.power.degree) }}</p>
            </template>
            <template v-else>
              <p class="mt-2 text-xl font-bold text-gray-300">—</p>
              <p class="mt-0.5 text-[11px] text-gray-400">尚無紀錄</p>
            </template>
          </article>
        </div>
      </section>

      <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div class="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 lg:px-6">
          <div class="flex items-center gap-3">
            <div class="rounded-lg bg-cyan-50 p-2">
              <LucideWaves class="h-5 w-5 text-cyan-700" />
            </div>
            <div>
              <h2 class="font-semibold text-gray-900">近三日生態水位池紀錄</h2>
              <p class="mt-0.5 text-xs text-gray-500">{{ recentElectricalRangeLabel }}</p>
            </div>
          </div>
          <NuxtLink to="/admin/electrical/pond" class="shrink-0 text-xs font-medium text-teal-700 hover:text-teal-800">
            完整紀錄
          </NuxtLink>
        </div>

        <div v-if="pondStatus === 'pending' || pondStatus === 'idle'" class="flex items-center justify-center gap-2 px-6 py-10 text-sm text-gray-500">
          <LucideLoader2 class="h-5 w-5 animate-spin text-teal-700" />
          載入水位資料中
        </div>
        <div v-else-if="pondError" class="px-5 py-8 text-center lg:px-6">
          <p class="text-sm font-medium text-gray-700">水位紀錄載入失敗</p>
          <button type="button" class="mt-2 text-xs font-medium text-teal-700 hover:text-teal-800" @click="refreshPondReadings()">
            重新載入
          </button>
        </div>
        <div v-else class="grid grid-cols-3 divide-x divide-gray-100">
          <article v-for="day in recentElectricalDays" :key="day.date" class="min-w-0 px-3 py-5 text-center sm:px-5">
            <p class="text-xs font-medium text-gray-500">{{ day.weekdayLabel }} {{ day.dateLabel }}</p>
            <template v-if="day.pond">
              <p class="mt-2 truncate text-xl font-bold text-gray-900">{{ formatCount(day.pond.waterLevel) }}</p>
              <p class="mt-0.5 text-[11px] text-gray-400">CM</p>
              <p v-if="day.pond.notes" class="mt-2 truncate text-xs text-gray-500" :title="day.pond.notes">{{ day.pond.notes }}</p>
            </template>
            <template v-else>
              <p class="mt-2 text-xl font-bold text-gray-300">—</p>
              <p class="mt-0.5 text-[11px] text-gray-400">尚無紀錄</p>
            </template>
          </article>
        </div>
      </section>
    </div>

    <DashboardActivitySection
      v-if="showAssignedActivities"
      v-model:selected-date="assignedDate"
      title="我的指派活動"
      description="指派給您且活動期間涵蓋當日"
      activity-count-label="指派活動數"
      empty-message="這一天沒有指派給您的活動"
      :overview="assignedOverview"
      :status="assignedStatus"
      :error="assignedError"
      @refresh="refreshAssignedOverview()"
    />

    <DashboardActivitySection
      v-if="showDailyDetails"
      v-model:selected-date="dailyDate"
      title="每日活動明細"
      description="活動期間涵蓋當日的所有園區活動"
      :overview="dailyOverview"
      :status="dailyStatus"
      :error="dailyError"
      @refresh="refreshDailyOverview()"
    />
  </div>
</template>
