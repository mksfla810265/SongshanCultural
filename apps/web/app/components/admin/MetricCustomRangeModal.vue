<script setup lang="ts">
import dayjs, { type Dayjs } from 'dayjs'

const props = defineProps<{
  open: boolean
  initialStart: string
  initialEnd: string
}>()

const emit = defineEmits<{
  'close': []
  'apply': [range: { startDate: string, endDate: string }]
}>()

const startDate = ref('')
const endDate = ref('')
const visibleMonth = ref(dayjs().startOf('month'))
const errorMessage = ref('')
const weekdays = ['日', '一', '二', '三', '四', '五', '六']
const selectingEnd = computed(() => Boolean(startDate.value && !endDate.value))
const displayedMonths = computed(() => [visibleMonth.value, visibleMonth.value.add(1, 'month')])
const displayValue = computed(() => {
  if (startDate.value && endDate.value) return `${displayDate(startDate.value)} ～ ${displayDate(endDate.value)}`
  if (startDate.value) return `${displayDate(startDate.value)} ～ 選擇訖日`
  return '尚未選擇日期區間'
})

watch(
  () => props.open,
  (open) => {
    if (!open) return
    startDate.value = normalizeDate(props.initialStart)
    endDate.value = normalizeDate(props.initialEnd)
    visibleMonth.value = dayjs(startDate.value || undefined).startOf('month')
    errorMessage.value = ''
  },
)

function normalizeDate(value?: string | null) {
  if (!value) return ''
  const match = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (!match) return ''
  const [, year, month, date] = match
  if (!year || !month || !date) return ''
  return `${year}-${month.padStart(2, '0')}-${date.padStart(2, '0')}`
}

function displayDate(value: string) {
  return value.replaceAll('-', '/')
}

function calendarDays(month: Dayjs): Array<Dayjs | null> {
  const firstDay = month.startOf('month')
  const cells: Array<Dayjs | null> = [
    ...Array.from({ length: firstDay.day() }, () => null),
    ...Array.from({ length: month.daysInMonth() }, (_, index) => firstDay.add(index, 'day')),
  ]
  return [...cells, ...Array.from({ length: 42 - cells.length }, () => null)]
}

function selectDate(date: Dayjs) {
  const value = date.format('YYYY-MM-DD')
  errorMessage.value = ''

  if (!startDate.value || endDate.value) {
    startDate.value = value
    endDate.value = ''
    return
  }

  if (value < startDate.value) {
    startDate.value = value
    return
  }

  endDate.value = value
}

function isRangeStart(date: Dayjs) {
  return startDate.value === date.format('YYYY-MM-DD')
}

function isRangeEnd(date: Dayjs) {
  return endDate.value === date.format('YYYY-MM-DD')
}

function isInRange(date: Dayjs) {
  const value = date.format('YYYY-MM-DD')
  return Boolean(startDate.value && endDate.value && value >= startDate.value && value <= endDate.value)
}

function shiftMonth(direction: -1 | 1) {
  visibleMonth.value = visibleMonth.value.add(direction, 'month')
}

function applyRange() {
  errorMessage.value = ''
  if (!startDate.value || !endDate.value) {
    errorMessage.value = '請選擇開始與結束日期。'
    return
  }

  emit('apply', { startDate: startDate.value, endDate: endDate.value })
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) emit('close')
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/50 p-3 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="metric-custom-range-title"
        @mousedown.self="emit('close')"
      >
        <section class="max-h-[calc(100vh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]">
          <header class="flex items-center justify-between border-b border-gray-100 px-4 py-3 sm:px-5">
            <div>
              <h2 id="metric-custom-range-title" class="text-base font-bold text-gray-900">自訂查詢期間</h2>
              <p class="mt-0.5 text-xs text-gray-500">{{ selectingEnd ? '請選擇訖日' : '請先選擇起日' }}</p>
            </div>
            <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="關閉" @click="emit('close')">
              <LucideX class="h-5 w-5" />
            </button>
          </header>

          <div class="relative grid gap-6 p-4 md:grid-cols-2 md:gap-8 md:p-6">
            <button type="button" class="absolute left-4 top-4 z-10 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700 md:left-6 md:top-6" aria-label="前一個月" @click="shiftMonth(-1)">
              <LucideChevronLeft class="h-5 w-5" />
            </button>
            <button type="button" class="absolute right-4 top-4 z-10 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700 md:right-6 md:top-6" aria-label="後一個月" @click="shiftMonth(1)">
              <LucideChevronRight class="h-5 w-5" />
            </button>

            <div v-for="month in displayedMonths" :key="month.format('YYYY-MM')" class="min-w-0">
              <h3 class="mb-4 text-center text-base font-bold text-gray-800">{{ month.format('YYYY 年 M 月') }}</h3>
              <div class="grid grid-cols-7 text-center text-xs font-semibold text-gray-500">
                <span v-for="weekday in weekdays" :key="weekday" class="py-2">{{ weekday }}</span>
              </div>
              <div class="grid grid-cols-7 gap-y-1">
                <div
                  v-for="(date, dayIndex) in calendarDays(month)"
                  :key="date?.format('YYYY-MM-DD') ?? `${month.format('YYYY-MM')}-blank-${dayIndex}`"
                  class="relative flex h-10 items-center justify-center"
                  :class="date && isInRange(date) ? 'bg-teal-100' : ''"
                >
                  <button
                    v-if="date"
                    type="button"
                    class="relative z-10 flex h-9 w-9 items-center justify-center rounded-full text-sm font-medium text-gray-800 transition hover:bg-teal-50 hover:text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-300"
                    :class="isRangeStart(date) || isRangeEnd(date) ? 'bg-teal-700 text-white shadow-sm hover:bg-teal-800 hover:text-white' : ''"
                    :aria-label="date.format('YYYY 年 M 月 D 日')"
                    @click="selectDate(date)"
                  >
                    {{ date.format('D') }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <footer class="flex flex-col gap-3 border-t border-gray-100 bg-gray-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div>
              <p class="text-sm text-gray-600">{{ displayValue }}</p>
              <p v-if="errorMessage" class="mt-1 text-xs text-rose-700">{{ errorMessage }}</p>
            </div>
            <div class="flex justify-end gap-2">
              <button type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="emit('close')">取消</button>
              <button type="button" :disabled="!startDate || !endDate" class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-gray-300" @click="applyRange">套用日期</button>
            </div>
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>
