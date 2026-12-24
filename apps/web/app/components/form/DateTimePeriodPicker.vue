<script setup lang="ts">
import dayjs, { type Dayjs } from 'dayjs'
import { onKeyStroke } from '@vueuse/core'

defineOptions({ inheritAttrs: false })

export interface DateTimePeriod {
  start: string
  end: string
}

const props = withDefaults(defineProps<{
  modelValue?: DateTimePeriod
  required?: boolean
  disabled?: boolean
  unavailablePeriods?: DateTimePeriod[]
  minDate?: string | null
  maxDate?: string | null
  allowedHours?: number[]
  allowedMinutes?: number[]
  allowedMinutesByHour?: Partial<Record<number, number[]>>
}>(), {
  modelValue: () => ({ start: '', end: '' }),
  required: false,
  disabled: false,
  unavailablePeriods: () => [],
})

const emit = defineEmits<{
  'update:modelValue': [value: DateTimePeriod]
  'change': [value: DateTimePeriod]
}>()

const attrs = useAttrs()
const pickerOpen = ref(false)
const visibleMonth = ref(dayjs().startOf('month'))
const draftDate = ref('')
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
const normalizedMinDate = computed(() => normalizeDate(props.minDate))
const normalizedMaxDate = computed(() => normalizeDate(props.maxDate))
const selectableDateRangeText = computed(() => {
  if (!normalizedMinDate.value && !normalizedMaxDate.value) return ''
  return `可選日期：${normalizedMinDate.value?.replaceAll('-', '/') || '不限'} ～ ${normalizedMaxDate.value?.replaceAll('-', '/') || '不限'}`
})
const hourOptions = computed(() => [...new Set(props.allowedHours ?? Array.from({ length: 24 }, (_, index) => index))]
  .filter(value => Number.isInteger(value) && value >= 0 && value <= 23)
  .sort((first, second) => first - second)
  .map(value => String(value).padStart(2, '0')))
const allowedTimeValues = computed(() => hourOptions.value.flatMap(hour => getMinuteOptions(hour)
  .map(minute => `${hour}:${minute}`)))
const occupiedPeriods = computed(() => props.unavailablePeriods
  .map(period => ({ start: parseDateTime(period.start), end: parseDateTime(period.end) }))
  .filter(period => period.start?.date === draftDate.value && period.end?.date === draftDate.value)
  .map(period => ({
    start: `${period.start!.hour}:${period.start!.minute}`,
    end: `${period.end!.hour}:${period.end!.minute}`,
  })))
const startHourOptions = computed(() => hourOptions.value.filter(hour => getMinuteOptions(hour)
  .some(minute => canUseAsStart(`${hour}:${minute}`))))
const startMinuteOptions = computed(() => getMinuteOptions(startHour.value)
  .filter(minute => canUseAsStart(`${startHour.value}:${minute}`)))
const startSelectionComplete = computed(() => Boolean(
  startHourOptions.value.includes(startHour.value)
  && startMinuteOptions.value.includes(startMinute.value),
))
const availableEndTimes = computed(() => {
  if (!startSelectionComplete.value) return []
  const startTime = `${startHour.value}:${startMinute.value}`

  return allowedTimeValues.value.filter(endTime => endTime > startTime && !overlapsOccupiedPeriod(startTime, endTime))
})
const endHourOptions = computed(() => {
  return [...new Set(availableEndTimes.value.map(time => time.slice(0, 2)))]
})
const endMinuteOptions = computed(() => {
  if (!endHourOptions.value.includes(endHour.value)) return []
  return availableEndTimes.value
    .filter(time => time.startsWith(`${endHour.value}:`))
    .map(time => time.slice(3, 5))
})
const normalizedPeriod = computed(() => ({
  start: parseDateTime(props.modelValue.start),
  end: parseDateTime(props.modelValue.end),
}))
const hasCompleteValue = computed(() => Boolean(normalizedPeriod.value.start && normalizedPeriod.value.end))
const displayValue = computed(() => {
  const start = normalizedPeriod.value.start
  const end = normalizedPeriod.value.end
  if (!start || !end) return '選擇日期、開始與結束時間'

  if (start.date === end.date) {
    return `${start.date.replaceAll('-', '/')}　${start.hour}:${start.minute} ～ ${end.hour}:${end.minute}`
  }
  return `${formatDateTime(start)} ～ ${formatDateTime(end)}`
})

function parseDateTime(value?: string | null) {
  const match = value?.trim().replace(' ', 'T').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/)
  if (!match?.[1] || !match[2] || !match[3]) return null
  return { date: match[1], hour: match[2], minute: match[3] }
}

function normalizeDate(value?: string | null) {
  const match = value?.trim().match(/^(\d{4}-\d{2}-\d{2})/)
  if (!match?.[1]) return null
  const parsed = dayjs(match[1])
  return parsed.isValid() && parsed.format('YYYY-MM-DD') === match[1] ? match[1] : null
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

function overlapsOccupiedPeriod(startTime: string, endTime: string) {
  return occupiedPeriods.value.some(period => startTime < period.end && endTime > period.start)
}

function canUseAsStart(startTime: string) {
  return allowedTimeValues.value.some(endTime => endTime > startTime && !overlapsOccupiedPeriod(startTime, endTime))
}

function calendarDays(month: Dayjs): Array<Dayjs | null> {
  const firstDay = month.startOf('month')
  const cells: Array<Dayjs | null> = [
    ...Array.from({ length: firstDay.day() }, () => null),
    ...Array.from({ length: month.daysInMonth() }, (_, index) => firstDay.add(index, 'day')),
  ]
  return [...cells, ...Array.from({ length: 42 - cells.length }, () => null)]
}

function isDateSelectable(date: Dayjs) {
  const dateValue = date.format('YYYY-MM-DD')
  return (!normalizedMinDate.value || dateValue >= normalizedMinDate.value)
    && (!normalizedMaxDate.value || dateValue <= normalizedMaxDate.value)
}

function canShiftMonth(direction: -1 | 1) {
  const targetMonth = visibleMonth.value.add(direction, 'month')
  const targetStart = targetMonth.startOf('month').format('YYYY-MM-DD')
  const targetEnd = targetMonth.endOf('month').format('YYYY-MM-DD')
  return (!normalizedMinDate.value || targetEnd >= normalizedMinDate.value)
    && (!normalizedMaxDate.value || targetStart <= normalizedMaxDate.value)
}

function openPicker() {
  if (props.disabled) return
  const start = normalizedPeriod.value.start
  const end = normalizedPeriod.value.end
  draftDate.value = start?.date ?? end?.date ?? ''
  startHour.value = start?.hour && startHourOptions.value.includes(start.hour) ? start.hour : ''
  startMinute.value = start?.minute && startMinuteOptions.value.includes(start.minute) ? start.minute : ''
  endHour.value = end?.hour && endHourOptions.value.includes(end.hour) ? end.hour : ''
  endMinute.value = end?.minute && endMinuteOptions.value.includes(end.minute) ? end.minute : ''
  const initialDate = draftDate.value && isDateSelectable(dayjs(draftDate.value))
    ? draftDate.value
    : normalizedMinDate.value || normalizedMaxDate.value || undefined
  visibleMonth.value = dayjs(initialDate).startOf('month')
  errorMessage.value = ''
  pickerOpen.value = true
}

function closePicker() {
  pickerOpen.value = false
}

function selectDate(date: Dayjs) {
  if (!isDateSelectable(date)) return
  draftDate.value = date.format('YYYY-MM-DD')
  errorMessage.value = ''
}

function updateStartHour(event: Event) {
  startHour.value = (event.target as HTMLSelectElement).value
  if (!startMinuteOptions.value.includes(startMinute.value)) startMinute.value = ''
  errorMessage.value = ''
}

function updateEndHour(event: Event) {
  endHour.value = (event.target as HTMLSelectElement).value
  if (!endMinuteOptions.value.includes(endMinute.value)) endMinute.value = ''
  errorMessage.value = ''
}

function applySelection() {
  if (!draftDate.value) {
    errorMessage.value = '請選擇隔離日期。'
    return
  }
  if (!isDateSelectable(dayjs(draftDate.value))) {
    errorMessage.value = `隔離日期必須介於 ${normalizedMinDate.value?.replaceAll('-', '/') || '指定起日'} 至 ${normalizedMaxDate.value?.replaceAll('-', '/') || '指定迄日'}。`
    return
  }
  if (!startHour.value || !startMinute.value || !endHour.value || !endMinute.value) {
    errorMessage.value = '請完整選擇開始與結束時間。'
    return
  }

  const start = `${draftDate.value}T${startHour.value}:${startMinute.value}`
  const end = `${draftDate.value}T${endHour.value}:${endMinute.value}`
  if (end <= start) {
    errorMessage.value = '結束時間必須晚於開始時間。'
    return
  }

  const period = { start, end }
  emit('update:modelValue', period)
  emit('change', period)
  closePicker()
}

function clearSelection() {
  const period = { start: '', end: '' }
  emit('update:modelValue', period)
  emit('change', period)
  closePicker()
}

function shiftMonth(direction: -1 | 1) {
  if (!canShiftMonth(direction)) return
  visibleMonth.value = visibleMonth.value.add(direction, 'month')
}

onKeyStroke('Escape', () => {
  if (pickerOpen.value) closePicker()
})

watch(() => props.disabled, (disabled) => {
  if (disabled) closePicker()
})

watch([draftDate, startHour, startMinute], () => {
  if (!startHourOptions.value.includes(startHour.value)) {
    startHour.value = ''
    startMinute.value = ''
  } else if (!startMinuteOptions.value.includes(startMinute.value)) {
    startMinute.value = ''
  }
  if (!startSelectionComplete.value || !endHourOptions.value.includes(endHour.value)) {
    endHour.value = ''
    endMinute.value = ''
    return
  }
  if (!endMinuteOptions.value.includes(endMinute.value)) endMinute.value = ''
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
      <span :class="hasCompleteValue ? 'font-medium text-gray-900' : 'text-gray-400'">{{ displayValue }}</span>
      <LucideCalendarClock class="h-4 w-4 shrink-0 text-gray-400" />
    </button>

    <input v-if="required" class="sr-only" tabindex="-1" aria-hidden="true" required :value="hasCompleteValue ? displayValue : ''">

    <Teleport to="body">
      <div v-if="pickerOpen" class="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/35 p-3 sm:p-6" @mousedown.self="closePicker">
        <section class="max-h-[calc(100vh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]" role="dialog" aria-modal="true" aria-label="選擇單日隔離時段">
          <header class="flex items-center justify-between border-b border-gray-100 px-4 py-3 sm:px-5">
            <div>
              <h3 class="text-base font-bold text-gray-900">選擇隔離日期與時間</h3>
              <p class="mt-0.5 text-xs text-gray-500">在同一個視窗完成日期、開始時間及結束時間</p>
              <p v-if="selectableDateRangeText" class="mt-1 text-xs font-medium text-teal-700">{{ selectableDateRangeText }}</p>
            </div>
            <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="關閉隔離時段選擇" @click="closePicker">
              <LucideX class="h-5 w-5" />
            </button>
          </header>

          <div class="grid gap-6 p-4 md:grid-cols-[1.2fr_1fr] md:p-6">
            <div class="min-w-0">
              <div class="mb-4 flex items-center justify-between">
                <button type="button" :disabled="!canShiftMonth(-1)" class="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-gray-500" aria-label="前一個月" @click="shiftMonth(-1)">
                  <LucideChevronLeft class="h-5 w-5" />
                </button>
                <h4 class="text-base font-bold text-gray-800">{{ visibleMonth.format('YYYY 年 M 月') }}</h4>
                <button type="button" :disabled="!canShiftMonth(1)" class="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-gray-500" aria-label="後一個月" @click="shiftMonth(1)">
                  <LucideChevronRight class="h-5 w-5" />
                </button>
              </div>

              <div class="grid grid-cols-7 text-center text-xs font-semibold text-gray-500">
                <span v-for="weekday in weekdays" :key="weekday" class="py-2">{{ weekday }}</span>
              </div>
              <div class="grid grid-cols-7 gap-y-1">
                <div v-for="(date, dayIndex) in calendarDays(visibleMonth)" :key="date?.format('YYYY-MM-DD') ?? `blank-${dayIndex}`" class="flex h-10 items-center justify-center">
                  <button
                    v-if="date"
                    type="button"
                    :disabled="!isDateSelectable(date)"
                    class="flex h-9 w-9 items-center justify-center rounded-full text-sm font-medium text-gray-800 transition hover:bg-teal-50 hover:text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-300 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent disabled:hover:text-gray-300"
                    :class="draftDate === date.format('YYYY-MM-DD') && isDateSelectable(date) ? 'bg-teal-700 text-white shadow-sm hover:bg-teal-800 hover:text-white' : ''"
                    :aria-label="date.format('YYYY 年 M 月 D 日')"
                    @click="selectDate(date)"
                  >
                    {{ date.format('D') }}
                  </button>
                </div>
              </div>
            </div>

            <div class="space-y-4 md:self-center">
              <fieldset class="rounded-xl border border-gray-200 p-4">
                <legend class="px-1 text-sm font-semibold text-gray-800">開始時間</legend>
                <div class="grid grid-cols-2 gap-2">
                  <label>
                    <span class="mb-1 block text-xs text-gray-500">時</span>
                    <select :value="startHour" class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" @change="updateStartHour">
                      <option value="">--</option>
                      <option v-for="hour in startHourOptions" :key="hour" :value="hour">{{ hour }}</option>
                    </select>
                  </label>
                  <label>
                    <span class="mb-1 block text-xs text-gray-500">分</span>
                    <select v-model="startMinute" class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" @change="errorMessage = ''">
                      <option value="">--</option>
                      <option v-for="minute in startMinuteOptions" :key="minute" :value="minute">{{ minute }}</option>
                    </select>
                  </label>
                </div>
              </fieldset>

              <fieldset
                :disabled="!startSelectionComplete"
                class="rounded-xl border border-gray-200 p-4 transition"
                :class="startSelectionComplete ? 'bg-white' : 'bg-gray-50 opacity-55'"
              >
                <legend class="px-1 text-sm font-semibold text-gray-800">結束時間</legend>
                <div class="grid grid-cols-2 gap-2">
                  <label>
                    <span class="mb-1 block text-xs text-gray-500">時</span>
                    <select :value="endHour" class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" @change="updateEndHour">
                      <option value="">--</option>
                      <option v-for="hour in endHourOptions" :key="hour" :value="hour">{{ hour }}</option>
                    </select>
                  </label>
                  <label>
                    <span class="mb-1 block text-xs text-gray-500">分</span>
                    <select v-model="endMinute" class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" @change="errorMessage = ''">
                      <option value="">--</option>
                      <option v-for="minute in endMinuteOptions" :key="minute" :value="minute">{{ minute }}</option>
                    </select>
                  </label>
                </div>
              </fieldset>
            </div>

            <p v-if="errorMessage" class="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 md:col-span-2">{{ errorMessage }}</p>
          </div>

          <footer class="flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-gray-50 px-4 py-3 sm:px-5">
            <button v-if="!required && hasCompleteValue" type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="clearSelection">清除</button>
            <button type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="closePicker">取消</button>
            <button type="button" class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800" @click="applySelection">套用隔離時段</button>
          </footer>
        </section>
      </div>
    </Teleport>
  </div>
</template>
