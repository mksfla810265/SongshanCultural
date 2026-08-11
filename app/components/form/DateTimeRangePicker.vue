<script setup lang="ts">
import dayjs, { type Dayjs } from 'dayjs'
import { onKeyStroke } from '@vueuse/core'

defineOptions({ inheritAttrs: false })

export interface DateTimeRange {
  start: string
  end: string
}

const props = withDefaults(defineProps<{
  modelValue?: DateTimeRange
  required?: boolean
  disabled?: boolean
  allowedHours?: number[]
  allowedMinutes?: number[]
  allowedMinutesByHour?: Partial<Record<number, number[]>>
}>(), {
  modelValue: () => ({ start: '', end: '' }),
  required: false,
  disabled: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: DateTimeRange]
  'change': [value: DateTimeRange]
}>()

const attrs = useAttrs()
const pickerOpen = ref(false)
const visibleMonth = ref(dayjs().startOf('month'))
const startDate = ref('')
const endDate = ref('')
const startHour = ref('')
const startMinute = ref('')
const endHour = ref('')
const endMinute = ref('')
const errorMessage = ref('')
const weekdays = ['日', '一', '二', '三', '四', '五', '六']
const triggerClass = computed(() => attrs.class)
const triggerAttrs = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})
const displayedMonths = computed(() => [visibleMonth.value, visibleMonth.value.add(1, 'month')])
const selectingEnd = computed(() => Boolean(startDate.value && !endDate.value))
const hourOptions = computed(() => [...new Set(props.allowedHours ?? Array.from({ length: 24 }, (_, index) => index))]
  .filter(value => Number.isInteger(value) && value >= 0 && value <= 23)
  .sort((first, second) => first - second)
  .map(value => String(value).padStart(2, '0')))
const startMinuteOptions = computed(() => getMinuteOptions(startHour.value))
const endMinuteOptions = computed(() => getMinuteOptions(endHour.value))
const normalizedRange = computed(() => ({
  start: parseDateTime(props.modelValue.start),
  end: parseDateTime(props.modelValue.end),
}))
const displayValue = computed(() => {
  const start = normalizedRange.value.start
  const end = normalizedRange.value.end
  if (!start) return '選擇日期時間區間'
  if (!end) return `${formatDateTime(start)} ～ 選擇結束時間`
  return `${formatDateTime(start)} ～ ${formatDateTime(end)}`
})

function parseDateTime(value?: string | null) {
  const match = value?.trim().replace(' ', 'T').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/)
  if (!match?.[1] || !match[2] || !match[3]) return null
  return { date: match[1], hour: match[2], minute: match[3] }
}

function formatDateTime(value: { date: string, hour: string, minute: string }) {
  return `${value.date.replaceAll('-', '/')} ${value.hour}:${value.minute}`
}

function getMinuteOptions(hourValue: string) {
  const numericHour = Number(hourValue)
  const configured = Number.isInteger(numericHour) ? props.allowedMinutesByHour?.[numericHour] : undefined
  return [...new Set(configured ?? props.allowedMinutes ?? [0, 30])]
    .filter(value => Number.isInteger(value) && value >= 0 && value <= 59)
    .sort((first, second) => first - second)
    .map(value => String(value).padStart(2, '0'))
}

function calendarDays(month: Dayjs): Array<Dayjs | null> {
  const firstDay = month.startOf('month')
  const cells: Array<Dayjs | null> = [
    ...Array.from({ length: firstDay.day() }, () => null),
    ...Array.from({ length: month.daysInMonth() }, (_, index) => firstDay.add(index, 'day')),
  ]
  return [...cells, ...Array.from({ length: 42 - cells.length }, () => null)]
}

function openPicker() {
  if (props.disabled) return
  const start = normalizedRange.value.start
  const end = normalizedRange.value.end
  startDate.value = start?.date ?? ''
  startHour.value = start?.hour && hourOptions.value.includes(start.hour) ? start.hour : ''
  startMinute.value = start?.minute && getMinuteOptions(startHour.value).includes(start.minute) ? start.minute : ''
  endDate.value = end?.date ?? ''
  endHour.value = end?.hour && hourOptions.value.includes(end.hour) ? end.hour : ''
  endMinute.value = end?.minute && getMinuteOptions(endHour.value).includes(end.minute) ? end.minute : ''
  visibleMonth.value = dayjs(startDate.value || undefined).startOf('month')
  errorMessage.value = ''
  pickerOpen.value = true
}

function closePicker() {
  pickerOpen.value = false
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

function isRangeEdge(date: Dayjs) {
  const value = date.format('YYYY-MM-DD')
  return value === startDate.value || value === endDate.value
}

function isInRange(date: Dayjs) {
  const value = date.format('YYYY-MM-DD')
  return Boolean(startDate.value && endDate.value && value >= startDate.value && value <= endDate.value)
}

function updateStartHour(event: Event) {
  startHour.value = (event.target as HTMLSelectElement).value
  if (!startMinuteOptions.value.includes(startMinute.value)) startMinute.value = ''
}

function updateEndHour(event: Event) {
  endHour.value = (event.target as HTMLSelectElement).value
  if (!endMinuteOptions.value.includes(endMinute.value)) endMinute.value = ''
}

function applySelection() {
  if (!startDate.value || !endDate.value || !startHour.value || !startMinute.value || !endHour.value || !endMinute.value) {
    errorMessage.value = '請完整選擇開始與結束日期時間。'
    return
  }
  const start = `${startDate.value}T${startHour.value}:${startMinute.value}`
  const end = `${endDate.value}T${endHour.value}:${endMinute.value}`
  if (end < start) {
    errorMessage.value = '結束時間不可早於開始時間。'
    return
  }
  const range = { start, end }
  emit('update:modelValue', range)
  emit('change', range)
  closePicker()
}

function clearSelection() {
  const range = { start: '', end: '' }
  emit('update:modelValue', range)
  emit('change', range)
  closePicker()
}

function shiftMonth(direction: -1 | 1) {
  visibleMonth.value = visibleMonth.value.add(direction, 'month')
}

onKeyStroke('Escape', () => {
  if (pickerOpen.value) closePicker()
})

watch(() => props.disabled, (disabled) => {
  if (disabled) closePicker()
})
</script>

<template>
  <div>
    <button
      v-bind="triggerAttrs"
      type="button"
      :disabled="disabled"
      :aria-expanded="pickerOpen"
      aria-haspopup="dialog"
      class="flex w-full items-center justify-between gap-3 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-left text-sm transition hover:border-teal-400 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:opacity-70"
      :class="triggerClass"
      @click="openPicker"
    >
      <span :class="normalizedRange.start ? 'font-medium text-gray-900' : 'text-gray-400'">{{ displayValue }}</span>
      <LucideCalendarClock class="h-4 w-4 shrink-0 text-gray-400" />
    </button>

    <input v-if="required" class="sr-only" tabindex="-1" aria-hidden="true" required :value="normalizedRange.start && normalizedRange.end ? displayValue : ''">

    <Teleport to="body">
      <div v-if="pickerOpen" class="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/35 p-3 sm:p-6" @mousedown.self="closePicker">
        <section class="max-h-[calc(100vh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]" role="dialog" aria-modal="true" aria-label="選擇日期時間區間">
          <header class="flex items-center justify-between border-b border-gray-100 px-4 py-3 sm:px-5">
            <div>
              <h3 class="text-base font-bold text-gray-900">選擇日期時間區間</h3>
              <p class="mt-0.5 text-xs text-gray-500">{{ selectingEnd ? '請選擇結束日期' : '請先選擇開始日期' }}</p>
            </div>
            <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="關閉日期時間區間選擇" @click="closePicker"><LucideX class="h-5 w-5" /></button>
          </header>

          <div class="relative grid gap-6 p-4 md:grid-cols-2 md:gap-8 md:p-6">
            <button type="button" class="absolute left-4 top-4 z-10 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700 md:left-6 md:top-6" aria-label="前一個月" @click="shiftMonth(-1)"><LucideChevronLeft class="h-5 w-5" /></button>
            <button type="button" class="absolute right-4 top-4 z-10 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700 md:right-6 md:top-6" aria-label="後一個月" @click="shiftMonth(1)"><LucideChevronRight class="h-5 w-5" /></button>
            <div v-for="month in displayedMonths" :key="month.format('YYYY-MM')" class="min-w-0">
              <h4 class="mb-4 text-center text-base font-bold text-gray-800">{{ month.format('YYYY 年 M 月') }}</h4>
              <div class="grid grid-cols-7 text-center text-xs font-semibold text-gray-500"><span v-for="weekday in weekdays" :key="weekday" class="py-2">{{ weekday }}</span></div>
              <div class="grid grid-cols-7 gap-y-1">
                <div v-for="(date, dayIndex) in calendarDays(month)" :key="date?.format('YYYY-MM-DD') ?? `${month.format('YYYY-MM')}-${dayIndex}`" class="relative flex h-10 items-center justify-center" :class="date && isInRange(date) ? 'bg-teal-100' : ''">
                  <button v-if="date" type="button" class="relative z-10 flex h-9 w-9 items-center justify-center rounded-full text-sm font-medium text-gray-800 transition hover:bg-teal-50 hover:text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-300" :class="isRangeEdge(date) ? 'bg-teal-700 text-white shadow-sm hover:bg-teal-800 hover:text-white' : ''" @click="selectDate(date)">{{ date.format('D') }}</button>
                </div>
              </div>
            </div>
          </div>

          <div class="grid gap-4 border-t border-gray-100 px-4 py-4 sm:grid-cols-2 sm:px-5">
            <fieldset class="rounded-xl border border-gray-200 p-3">
              <legend class="px-1 text-sm font-semibold text-gray-800">開始時間</legend>
              <p class="mb-2 text-xs text-gray-500">{{ startDate ? startDate.replaceAll('-', '/') : '尚未選擇日期' }}</p>
              <div class="grid grid-cols-2 gap-2">
                <select :value="startHour" class="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" @change="updateStartHour"><option value="">時</option><option v-for="hour in hourOptions" :key="hour" :value="hour">{{ hour }}</option></select>
                <select v-model="startMinute" class="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"><option value="">分</option><option v-for="minute in startMinuteOptions" :key="minute" :value="minute">{{ minute }}</option></select>
              </div>
            </fieldset>
            <fieldset class="rounded-xl border border-gray-200 p-3">
              <legend class="px-1 text-sm font-semibold text-gray-800">結束時間</legend>
              <p class="mb-2 text-xs text-gray-500">{{ endDate ? endDate.replaceAll('-', '/') : '尚未選擇日期' }}</p>
              <div class="grid grid-cols-2 gap-2">
                <select :value="endHour" class="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" @change="updateEndHour"><option value="">時</option><option v-for="hour in hourOptions" :key="hour" :value="hour">{{ hour }}</option></select>
                <select v-model="endMinute" class="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"><option value="">分</option><option v-for="minute in endMinuteOptions" :key="minute" :value="minute">{{ minute }}</option></select>
              </div>
            </fieldset>
            <p v-if="errorMessage" class="text-sm text-rose-700 sm:col-span-2">{{ errorMessage }}</p>
          </div>

          <footer class="flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-gray-50 px-4 py-3 sm:px-5">
            <button v-if="!required && (normalizedRange.start || normalizedRange.end)" type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="clearSelection">清除</button>
            <button type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="closePicker">取消</button>
            <button type="button" class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800" @click="applySelection">套用時間</button>
          </footer>
        </section>
      </div>
    </Teleport>
  </div>
</template>
