<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core'
import dayjs, { type Dayjs } from 'dayjs'

type ViewMode = 'week' | 'month'

const props = withDefaults(defineProps<{
  modelValue: string
  counts?: Record<string, number>
  weekOnly?: boolean
  visibleDayCount?: number
  mobileVisibleDayCount?: number
  compact?: boolean
  showCounts?: boolean
}>(), {
  counts: () => ({}),
  weekOnly: false,
  visibleDayCount: 7,
  compact: false,
  showCounts: true,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'range-change': [value: { startDate: string, endDate: string }]
}>()

const today = dayjs().format('YYYY-MM-DD')
const viewMode = ref<ViewMode>('week')
const anchorDate = ref(validDate(props.modelValue) || today)
const slideDirection = ref<'left' | 'right'>('right')
const isMobile = useMediaQuery('(width < 40rem)')
const normalizedDayCount = computed(() => {
  const count = isMobile.value ? props.mobileVisibleDayCount ?? props.visibleDayCount : props.visibleDayCount
  return Math.min(7, Math.max(1, Math.trunc(count)))
})
const isCustomDayRange = computed(() => normalizedDayCount.value !== 7)
const compactRangeStart = ref(centeredRangeStart(anchorDate.value))

const weekStart = computed(() => mondayOf(dayjs(anchorDate.value)))
const monthStart = computed(() => dayjs(anchorDate.value).startOf('month'))
const monthGridStart = computed(() => mondayOf(monthStart.value))
const monthGridEnd = computed(() => {
  const end = monthStart.value.endOf('month')
  return end.add((7 - end.day()) % 7, 'day')
})

const visibleDates = computed(() => {
  if (isCustomDayRange.value) {
    const start = dayjs(compactRangeStart.value)
    return Array.from({ length: normalizedDayCount.value }, (_, index) => start.add(index, 'day'))
  }

  const start = viewMode.value === 'week' ? weekStart.value : monthGridStart.value
  const end = viewMode.value === 'week' ? start.add(6, 'day') : monthGridEnd.value
  const days = end.diff(start, 'day') + 1

  return Array.from({ length: days }, (_, index) => start.add(index, 'day'))
})

const visibleRange = computed(() => ({
  startDate: visibleDates.value[0]?.format('YYYY-MM-DD') || today,
  endDate: visibleDates.value.at(-1)?.format('YYYY-MM-DD') || today,
}))

const periodTitle = computed(() => {
  if (viewMode.value === 'month' && !isCustomDayRange.value) {
    return monthStart.value.format('YYYY 年 MM 月')
  }

  return `${visibleRange.value.startDate.replaceAll('-', '/')}－${visibleRange.value.endDate.replaceAll('-', '/')}`
})

const periodKey = computed(() => `${viewMode.value}-${normalizedDayCount.value}-${visibleRange.value.startDate}`)

watch(() => props.modelValue, (date) => {
  const nextDate = validDate(date)
  if (nextDate && nextDate !== anchorDate.value) {
    anchorDate.value = nextDate

    if (
      isCustomDayRange.value
      && (
        dayjs(nextDate).isBefore(visibleRange.value.startDate, 'day')
        || dayjs(nextDate).isAfter(visibleRange.value.endDate, 'day')
      )
    ) {
      compactRangeStart.value = centeredRangeStart(nextDate)
    }
  }
})

watch(normalizedDayCount, () => {
  viewMode.value = 'week'
  compactRangeStart.value = centeredRangeStart(anchorDate.value)
})

watch(
  () => [visibleRange.value.startDate, visibleRange.value.endDate] as const,
  ([startDate, endDate]) => emit('range-change', { startDate, endDate }),
  { immediate: true },
)

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = dayjs(value)
  return date.isValid() && date.format('YYYY-MM-DD') === value ? value : null
}

function mondayOf(date: Dayjs) {
  return date.subtract((date.day() + 6) % 7, 'day').startOf('day')
}

function centeredRangeStart(date: string) {
  return dayjs(date)
    .subtract(Math.floor(normalizedDayCount.value / 2), 'day')
    .format('YYYY-MM-DD')
}

function weekdayLabel(date: Dayjs) {
  return ['日', '一', '二', '三', '四', '五', '六'][date.day()]
}

function activityCount(date: Dayjs) {
  return props.counts[date.format('YYYY-MM-DD')] || 0
}

function isOutsideCurrentMonth(date: Dayjs) {
  return viewMode.value === 'month' && !date.isSame(monthStart.value, 'month')
}

function selectDate(date: Dayjs) {
  const dateText = date.format('YYYY-MM-DD')
  anchorDate.value = dateText
  emit('update:modelValue', dateText)
}

function shiftPeriod(direction: -1 | 1) {
  slideDirection.value = direction > 0 ? 'right' : 'left'

  if (isCustomDayRange.value) {
    const dayCount = normalizedDayCount.value
    compactRangeStart.value = dayjs(compactRangeStart.value).add(direction * dayCount, 'day').format('YYYY-MM-DD')
    selectDate(dayjs(props.modelValue || anchorDate.value).add(direction * dayCount, 'day'))
    return
  }

  const unit = viewMode.value === 'week' ? 'week' : 'month'
  const nextDate = dayjs(props.modelValue || anchorDate.value).add(direction, unit)
  selectDate(nextDate)
}

function setViewMode(mode: ViewMode) {
  if (mode === viewMode.value) return
  viewMode.value = mode
  anchorDate.value = validDate(props.modelValue) || today
}

function goToToday() {
  anchorDate.value = today
  if (isCustomDayRange.value) {
    compactRangeStart.value = centeredRangeStart(today)
  }
  emit('update:modelValue', today)
}
</script>

<template>
  <div>
    <template v-if="compact">
      <div class="mb-2 flex items-center justify-between gap-3">
        <p class="text-xs font-semibold text-gray-500">{{ periodTitle }}</p>
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50"
          @click="goToToday"
        >
          <LucideCalendarDays class="h-3.5 w-3.5" />
          今天
        </button>
      </div>

      <div class="grid grid-cols-[auto_1fr_auto] items-center gap-2">
        <button
          type="button"
          class="inline-flex h-12 w-8 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:border-teal-300 hover:text-teal-700 sm:w-9"
          :title="`前 ${normalizedDayCount} 天`"
          @click="shiftPeriod(-1)"
        >
          <LucideChevronLeft class="h-4 w-4" />
        </button>

        <div class="overflow-hidden">
          <Transition :name="slideDirection === 'right' ? 'period-slide-right' : 'period-slide-left'" mode="out-in">
            <div
              :key="periodKey"
              class="grid gap-1.5"
              :style="{ gridTemplateColumns: `repeat(${normalizedDayCount}, minmax(0, 1fr))` }"
            >
              <button
                v-for="date in visibleDates"
                :key="date.format('YYYY-MM-DD')"
                type="button"
                class="relative flex min-h-24 min-w-0 flex-col items-center justify-center rounded-md border py-2 text-center transition-colors"
                :class="[
                  mobileVisibleDayCount ? 'px-0.5 sm:px-1' : 'px-1.5',
                  modelValue === date.format('YYYY-MM-DD')
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-gray-200 bg-white text-gray-600 hover:border-teal-300',
                  date.format('YYYY-MM-DD') === today ? 'ring-1 ring-teal-300' : '',
                ]"
                @click="selectDate(date)"
              >
                <span class="block text-[11px]">週{{ weekdayLabel(date) }}</span>
                <span class="mt-0.5 block text-sm font-semibold">{{ date.format('MM/DD') }}</span>
                <span v-if="date.format('YYYY-MM-DD') === today" class="mt-0.5 block text-[10px] font-medium text-teal-700">今天</span>
                <span
                  v-if="showCounts && counts[date.format('YYYY-MM-DD')] !== undefined"
                  class="absolute top-0.5 right-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-0.5 text-[10px] leading-none font-semibold tabular-nums"
                  :class="activityCount(date) > 0 ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-400'"
                >
                  {{ activityCount(date) }}<span class="sr-only"> 場活動</span>
                </span>
              </button>
            </div>
          </Transition>
        </div>

        <button
          type="button"
          class="inline-flex h-12 w-8 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:border-teal-300 hover:text-teal-700 sm:w-9"
          :title="`後 ${normalizedDayCount} 天`"
          @click="shiftPeriod(1)"
        >
          <LucideChevronRight class="h-4 w-4" />
        </button>
      </div>
    </template>

    <template v-else>
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div v-if="!weekOnly" class="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1">
        <button
          type="button"
          class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
          :class="viewMode === 'week' ? 'bg-white text-teal-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'"
          @click="setViewMode('week')"
        >
          週檢視
        </button>
        <button
          type="button"
          class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
          :class="viewMode === 'month' ? 'bg-white text-teal-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'"
          @click="setViewMode('month')"
        >
          月檢視
        </button>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-medium text-teal-700 transition-colors hover:bg-teal-100"
        @click="goToToday"
      >
        <LucideCalendarDays class="h-4 w-4" />
        回到本日
      </button>
      </div>

      <div class="mb-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
        <button
          type="button"
          class="inline-flex h-10 w-10 items-center justify-center rounded-md border border-gray-200 text-gray-600 hover:border-teal-300 hover:text-teal-700"
          :title="viewMode === 'week' ? '上一週' : '上一個月'"
          @click="shiftPeriod(-1)"
        >
          <LucideChevronLeft class="h-5 w-5" />
        </button>

        <p class="text-center text-sm font-semibold text-gray-700">{{ periodTitle }}</p>

        <button
          type="button"
          class="inline-flex h-10 w-10 items-center justify-center rounded-md border border-gray-200 text-gray-600 hover:border-teal-300 hover:text-teal-700"
          :title="viewMode === 'week' ? '下一週' : '下一個月'"
          @click="shiftPeriod(1)"
        >
          <LucideChevronRight class="h-5 w-5" />
        </button>
      </div>

      <div class="overflow-x-auto overflow-y-hidden">
        <Transition :name="slideDirection === 'right' ? 'period-slide-right' : 'period-slide-left'" mode="out-in">
          <div :key="periodKey" :class="viewMode === 'month' ? 'min-w-[40rem]' : 'min-w-[28rem]'">
            <div v-if="viewMode === 'month'" class="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-medium text-gray-400">
              <span v-for="label in ['一', '二', '三', '四', '五', '六', '日']" :key="label">週{{ label }}</span>
            </div>

            <div class="grid grid-cols-7" :class="viewMode === 'month' ? 'gap-1' : 'gap-2'">
              <button
                v-for="date in visibleDates"
                :key="date.format('YYYY-MM-DD')"
                type="button"
                class="relative rounded-md border px-2 py-2 text-center transition-colors"
                :class="[
                  viewMode === 'month' ? 'min-h-16' : 'min-h-20',
                  modelValue === date.format('YYYY-MM-DD')
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-teal-300',
                  date.format('YYYY-MM-DD') === today ? 'ring-1 ring-teal-300' : '',
                  isOutsideCurrentMonth(date) ? 'bg-gray-50 text-gray-300' : '',
                ]"
                @click="selectDate(date)"
              >
                <span
                  class="absolute right-1.5 top-1.5 min-w-5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-4"
                  :class="activityCount(date) > 0 ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-400'"
                >
                  {{ activityCount(date) }}
                </span>
                <span v-if="viewMode === 'week'" class="block text-xs">週{{ weekdayLabel(date) }}</span>
                <span class="mt-1 block text-sm font-semibold">
                  {{ viewMode === 'month' ? date.format('D') : date.format('MM/DD') }}
                </span>
                <span v-if="date.format('YYYY-MM-DD') === today" class="mt-1 block text-[11px] text-teal-700">今天</span>
              </button>
            </div>
          </div>
        </Transition>
      </div>
    </template>
  </div>
</template>

<style scoped>
.period-slide-right-enter-active,
.period-slide-right-leave-active,
.period-slide-left-enter-active,
.period-slide-left-leave-active {
  transition: opacity 180ms ease, transform 220ms ease;
}

.period-slide-right-enter-from {
  opacity: 0;
  transform: translateX(24px);
}

.period-slide-right-leave-to {
  opacity: 0;
  transform: translateX(-24px);
}

.period-slide-left-enter-from {
  opacity: 0;
  transform: translateX(-24px);
}

.period-slide-left-leave-to {
  opacity: 0;
  transform: translateX(24px);
}
</style>
