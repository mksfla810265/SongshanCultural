<script setup lang="ts">
import dayjs, { type Dayjs } from 'dayjs'
import { onKeyStroke } from '@vueuse/core'
import { isParkClosureDate } from '#shared/utils/park-closure'
import { parkClosureDateSuffix } from '~/utils/activityDateRange'

defineOptions({ inheritAttrs: false })

export interface DateRange {
  start: string
  end: string
}

const props = withDefaults(
  defineProps<{
    modelValue?: DateRange
    label?: string
    startMin?: string
    startMax?: string
    endMin?: string
    endMax?: string
    blockParkClosure?: boolean
    required?: boolean
    disabled?: boolean
  }>(),
  {
    modelValue: () => ({ start: '', end: '' }),
    required: false,
    disabled: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: DateRange]
  'change': [value: DateRange]
  'focus': [event: FocusEvent]
}>()

const attrs = useAttrs()
const pickerOpen = ref(false)
const visibleMonth = ref(dayjs().startOf('month'))
const openingRange = ref<DateRange>({ start: '', end: '' })
const error = ref('')
const weekdays = ['日', '一', '二', '三', '四', '五', '六']

const triggerClass = computed(() => attrs.class)
const triggerAttrs = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})
const normalizedRange = computed<DateRange>(() => ({
  start: normalizeDate(props.modelValue.start),
  end: normalizeDate(props.modelValue.end),
}))
const selectingEnd = computed(() => Boolean(normalizedRange.value.start && !normalizedRange.value.end))
const displayedMonths = computed(() => [visibleMonth.value, visibleMonth.value.add(1, 'month')])
const displayValue = computed(() => {
  const { start, end } = normalizedRange.value
  if (start && end) {
    const closure = props.blockParkClosure ? parkClosureDateSuffix(start, end) : ''
    return `${displayDate(start)} ～ ${displayDate(end)}${closure}`
  }
  if (start) return `${displayDate(start)} ～ 選擇訖日`
  return '選擇日期區間'
})

function normalizeDate(value?: string | null) {
  if (!value) return ''

  const match = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (!match) return ''

  const [, year, month, day] = match
  if (!year || !month || !day) return ''

  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

function displayDate(value: string) {
  return value.replaceAll('-', '/')
}

function calendarDays(month: Dayjs): Array<Dayjs | null> {
  const firstDay = month.startOf('month')
  const leadingDays = firstDay.day()
  const days = Array.from({ length: month.daysInMonth() }, (_, index) => firstDay.add(index, 'day'))
  const cells: Array<Dayjs | null> = [
    ...Array.from({ length: leadingDays }, () => null),
    ...days,
  ]

  return [...cells, ...Array.from({ length: 42 - cells.length }, () => null)]
}

function isBetween(value: string, min?: string, max?: string) {
  const normalizedMin = normalizeDate(min)
  const normalizedMax = normalizeDate(max)
  return (!normalizedMin || value >= normalizedMin) && (!normalizedMax || value <= normalizedMax)
}

function isValidStart(value: string) {
  return isBetween(value, props.startMin, props.startMax)
}

function isValidEnd(value: string, start = normalizedRange.value.start) {
  if (!start || value < start) return false
  return isBetween(value, props.endMin, props.endMax)
}

function canSelectDate(date: Dayjs) {
  if (isClosedDate(date)) return false
  const value = date.format('YYYY-MM-DD')
  if (!selectingEnd.value) return isValidStart(value)

  return isValidEnd(value) || isValidStart(value)
}

function isClosedDate(date: Dayjs) {
  return props.blockParkClosure && isParkClosureDate(date.format('YYYY-MM-DD'))
}

function isRangeStart(date: Dayjs) {
  return normalizedRange.value.start === date.format('YYYY-MM-DD')
}

function isRangeEnd(date: Dayjs) {
  return normalizedRange.value.end === date.format('YYYY-MM-DD')
}

function isInRange(date: Dayjs) {
  const value = date.format('YYYY-MM-DD')
  const { start, end } = normalizedRange.value
  return Boolean(start && end && value >= start && value <= end)
}

function updateRange(range: DateRange, complete = false) {
  validate(range)
  emit('update:modelValue', range)
  if (complete) emit('change', range)
}

function selectDate(date: Dayjs) {
  if (!canSelectDate(date)) return

  const value = date.format('YYYY-MM-DD')
  const { start, end } = normalizedRange.value

  if (!start || end) {
    updateRange({ start: value, end: '' })
    return
  }

  if (!isValidEnd(value, start)) {
    updateRange({ start: value, end: '' })
    return
  }

  updateRange({ start, end: value }, true)
  pickerOpen.value = false
}

function initialVisibleMonth() {
  const selectedStart = normalizedRange.value.start
  if (selectedStart) return dayjs(selectedStart).startOf('month')

  let initial = dayjs().startOf('day')
  const min = normalizeDate(props.startMin)
  const max = normalizeDate(props.startMax)
  if (min && initial.format('YYYY-MM-DD') < min) initial = dayjs(min)
  if (max && initial.format('YYYY-MM-DD') > max) initial = dayjs(max)
  return initial.startOf('month')
}

function openPicker() {
  if (props.disabled) return
  openingRange.value = { ...normalizedRange.value }
  visibleMonth.value = initialVisibleMonth()
  pickerOpen.value = true
}

function cancelSelection() {
  if (normalizedRange.value.start !== openingRange.value.start || normalizedRange.value.end !== openingRange.value.end) {
    updateRange({ ...openingRange.value })
  }
  pickerOpen.value = false
}

function clearSelection() {
  updateRange({ start: '', end: '' }, true)
  pickerOpen.value = false
}

function shiftMonth(direction: -1 | 1) {
  visibleMonth.value = visibleMonth.value.add(direction, 'month')
}

function validate(range: DateRange) {
  error.value = range.start && range.end && range.end < range.start
    ? '結束日期不可早於開始日期'
    : ''
}

onKeyStroke('Escape', () => {
  if (pickerOpen.value) cancelSelection()
})

watch(() => props.disabled, (disabled) => {
  if (disabled) pickerOpen.value = false
})
</script>

<template>
  <fieldset class="space-y-2">
    <legend v-if="label" class="mb-1 block text-sm font-medium text-neutral-700">
      {{ label }}
    </legend>

    <button
      v-bind="triggerAttrs"
      type="button"
      :disabled="disabled"
      :aria-expanded="pickerOpen"
      aria-haspopup="dialog"
      class="flex w-full items-center justify-between gap-3 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-left text-sm transition hover:border-teal-400 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:opacity-70"
      :class="triggerClass"
      @focus="emit('focus', $event)"
      @click="openPicker"
    >
      <span :class="normalizedRange.start ? 'font-medium text-gray-900' : 'text-gray-400'">
        {{ displayValue }}
      </span>
      <LucideCalendarRange class="h-4 w-4 shrink-0 text-gray-400" />
    </button>

    <input v-if="required" class="sr-only" tabindex="-1" aria-hidden="true" required :value="normalizedRange.start && normalizedRange.end ? displayValue : ''">

    <p v-if="error" class="text-xs text-error">
      {{ error }}
    </p>

    <Teleport to="body">
      <div
        v-if="pickerOpen"
        class="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/35 p-3 sm:p-6"
        @mousedown.self="cancelSelection"
      >
        <section
          class="max-h-[calc(100vh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]"
          role="dialog"
          aria-modal="true"
          aria-label="選擇日期區間"
        >
          <header class="flex items-center justify-between border-b border-gray-100 px-4 py-3 sm:px-5">
            <div>
              <h3 class="text-base font-bold text-gray-900">選擇日期區間</h3>
              <p class="mt-0.5 text-xs text-gray-500">
                {{ selectingEnd ? '請選擇訖日' : '請先選擇起日' }}
              </p>
            </div>
            <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="取消選擇" @click="cancelSelection">
              <LucideX class="h-5 w-5" />
            </button>
          </header>

          <div class="relative grid gap-6 p-4 md:grid-cols-2 md:gap-8 md:p-6">
            <button
              type="button"
              class="absolute left-4 top-4 z-10 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700 md:left-6 md:top-6"
              aria-label="前兩個月"
              @click="shiftMonth(-1)"
            >
              <LucideChevronLeft class="h-5 w-5" />
            </button>
            <button
              type="button"
              class="absolute right-4 top-4 z-10 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700 md:right-6 md:top-6"
              aria-label="後兩個月"
              @click="shiftMonth(1)"
            >
              <LucideChevronRight class="h-5 w-5" />
            </button>

            <div v-for="month in displayedMonths" :key="month.format('YYYY-MM')" class="min-w-0">
              <h4 class="mb-4 text-center text-base font-bold text-gray-800">
                {{ month.format('YYYY 年 M 月') }}
              </h4>
              <div class="grid grid-cols-7 text-center text-xs font-semibold text-gray-500">
                <span v-for="weekday in weekdays" :key="weekday" class="py-2">{{ weekday }}</span>
              </div>
              <div class="grid grid-cols-7 gap-y-1">
                <div
                  v-for="(date, dayIndex) in calendarDays(month)"
                  :key="date?.format('YYYY-MM-DD') ?? `${month.format('YYYY-MM')}-blank-${dayIndex}`"
                  class="relative flex h-10 items-center justify-center"
                  :class="date && !isClosedDate(date) && isInRange(date) ? 'bg-teal-100' : ''"
                >
                  <button
                    v-if="date"
                    type="button"
                    :disabled="!canSelectDate(date)"
                    class="relative z-10 flex h-9 w-9 items-center justify-center text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-teal-300 disabled:cursor-not-allowed"
                    :class="isClosedDate(date)
                      ? 'flex-col gap-0.5 rounded-md bg-red-50 leading-none text-red-700'
                      : [
                        'rounded-full',
                        isRangeStart(date) || isRangeEnd(date)
                          ? 'bg-teal-700 text-white shadow-sm hover:bg-teal-800'
                          : canSelectDate(date)
                            ? 'text-gray-800 hover:bg-teal-50 hover:text-teal-800'
                            : 'text-gray-300',
                      ]"
                    :aria-label="`${date.format('YYYY 年 M 月 D 日')}${isClosedDate(date) ? ' 除夕休園' : ''}`"
                    :title="isClosedDate(date) ? '除夕休園' : undefined"
                    @click="selectDate(date)"
                  >
                    {{ date.format('D') }}
                    <span v-if="isClosedDate(date)" class="text-[10px]">除夕</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <footer class="flex flex-col gap-2 border-t border-gray-100 bg-gray-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p class="text-sm text-gray-600">
              {{ displayValue }}
            </p>
            <div class="flex justify-end gap-2">
              <button v-if="!required && (normalizedRange.start || normalizedRange.end)" type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="clearSelection">
                清除
              </button>
              <button type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="cancelSelection">
                取消
              </button>
            </div>
          </footer>
        </section>
      </div>
    </Teleport>
  </fieldset>
</template>
