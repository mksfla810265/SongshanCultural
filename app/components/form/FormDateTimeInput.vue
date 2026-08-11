<script setup lang="ts">
import dayjs, { type Dayjs } from 'dayjs'
import { onKeyStroke } from '@vueuse/core'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    modelValue?: string | null
    required?: boolean
    disabled?: boolean
    allowedHours?: number[]
    allowedMinutes?: number[]
    allowedMinutesByHour?: Partial<Record<number, number[]>>
    defaultHour?: string
    defaultMinute?: string
  }>(),
  {
    modelValue: '',
    required: false,
    disabled: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const attrs = useAttrs()
const pickerOpen = ref(false)
const visibleMonth = ref(dayjs().startOf('month'))
const draftDate = ref('')
const draftHour = ref('')
const draftMinute = ref('')
const weekdays = ['日', '一', '二', '三', '四', '五', '六']

const triggerClass = computed(() => attrs.class)
const triggerAttrs = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})
const normalizedValue = computed(() => parseDateTime(props.modelValue))
const displayValue = computed(() => normalizedValue.value
  ? `${normalizedValue.value.date.replaceAll('-', '/')} ${normalizedValue.value.hour}:${normalizedValue.value.minute}`
  : '')
const hourOptions = computed(() => {
  const hours = props.allowedHours ?? Array.from({ length: 24 }, (_, index) => index)
  return [...new Set(hours)]
    .filter(value => Number.isInteger(value) && value >= 0 && value <= 23)
    .sort((first, second) => first - second)
    .map(value => value.toString().padStart(2, '0'))
})
const minuteOptions = computed(() => getMinuteOptions(draftHour.value))
const selectionComplete = computed(() => Boolean(
  draftDate.value
  && hourOptions.value.includes(draftHour.value)
  && minuteOptions.value.includes(draftMinute.value),
))

function parseDateTime(value?: string | null) {
  const match = value?.trim().replace(' ', 'T').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/)
  if (!match) return null
  const [, date, hour, minute] = match
  if (!date || !hour || !minute) return null
  return { date, hour, minute }
}

function getMinuteOptions(hourValue: string) {
  const numericHour = Number(hourValue)
  const configuredMinutes = Number.isInteger(numericHour)
    ? props.allowedMinutesByHour?.[numericHour]
    : undefined
  const minutes = configuredMinutes ?? props.allowedMinutes ?? [0, 30]

  return [...new Set(minutes)]
    .filter(value => Number.isInteger(value) && value >= 0 && value <= 59)
    .sort((first, second) => first - second)
    .map(value => value.toString().padStart(2, '0'))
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
  const current = normalizedValue.value
  draftDate.value = current?.date ?? ''
  draftHour.value = current?.hour && hourOptions.value.includes(current.hour)
    ? current.hour
    : props.defaultHour && hourOptions.value.includes(props.defaultHour) ? props.defaultHour : ''
  draftMinute.value = current?.minute && getMinuteOptions(draftHour.value).includes(current.minute)
    ? current.minute
    : props.defaultMinute && getMinuteOptions(draftHour.value).includes(props.defaultMinute) ? props.defaultMinute : ''
  visibleMonth.value = dayjs(draftDate.value || undefined).startOf('month')
  pickerOpen.value = true
}

function closePicker() {
  pickerOpen.value = false
}

function selectDate(date: Dayjs) {
  draftDate.value = date.format('YYYY-MM-DD')
}

function updateHour(event: Event) {
  draftHour.value = (event.target as HTMLSelectElement).value
  if (!minuteOptions.value.includes(draftMinute.value)) draftMinute.value = ''
}

function applySelection() {
  if (!selectionComplete.value) return
  emit('update:modelValue', `${draftDate.value}T${draftHour.value}:${draftMinute.value}`)
  closePicker()
}

function clearSelection() {
  emit('update:modelValue', '')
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
      <span :class="displayValue ? 'font-medium text-gray-900' : 'text-gray-400'">
        {{ displayValue || 'yyyy/mm/dd hh:mm' }}
      </span>
      <LucideCalendarClock class="h-4 w-4 shrink-0 text-gray-400" />
    </button>

    <input v-if="required" class="sr-only" tabindex="-1" aria-hidden="true" required :value="normalizedValue ? displayValue : ''">

    <Teleport to="body">
      <div
        v-if="pickerOpen"
        class="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/35 p-3 sm:p-6"
        @mousedown.self="closePicker"
      >
        <section
          class="max-h-[calc(100vh-1.5rem)] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]"
          role="dialog"
          aria-modal="true"
          aria-label="選擇日期與時間"
        >
          <header class="flex items-center justify-between border-b border-gray-100 px-4 py-3 sm:px-5">
            <div>
              <h3 class="text-base font-bold text-gray-900">選擇日期與時間</h3>
              <p class="mt-0.5 text-xs text-gray-500">
                {{ draftDate ? `${draftDate.replaceAll('-', '/')} ${draftHour || '--'}:${draftMinute || '--'}` : '請先選擇日期' }}
              </p>
            </div>
            <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="關閉日期時間選擇" @click="closePicker">
              <LucideX class="h-5 w-5" />
            </button>
          </header>

          <div class="p-4 sm:p-6">
            <div class="mb-4 flex items-center justify-between">
              <button type="button" class="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700" aria-label="上一個月" @click="shiftMonth(-1)">
                <LucideChevronLeft class="h-5 w-5" />
              </button>
              <h4 class="text-base font-bold text-gray-800">{{ visibleMonth.format('YYYY 年 M 月') }}</h4>
              <button type="button" class="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700" aria-label="下一個月" @click="shiftMonth(1)">
                <LucideChevronRight class="h-5 w-5" />
              </button>
            </div>

            <div class="grid grid-cols-7 text-center text-xs font-semibold text-gray-500">
              <span v-for="weekday in weekdays" :key="weekday" class="py-2">{{ weekday }}</span>
            </div>
            <div class="grid grid-cols-7 gap-y-1">
              <div
                v-for="(date, dayIndex) in calendarDays(visibleMonth)"
                :key="date?.format('YYYY-MM-DD') ?? `blank-${dayIndex}`"
                class="flex h-10 items-center justify-center"
              >
                <button
                  v-if="date"
                  type="button"
                  class="flex h-9 w-9 items-center justify-center rounded-full text-sm font-medium text-gray-800 transition hover:bg-teal-50 hover:text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-300"
                  :class="draftDate === date.format('YYYY-MM-DD') ? 'bg-teal-700 text-white shadow-sm hover:bg-teal-800 hover:text-white' : ''"
                  :aria-label="date.format('YYYY 年 M 月 D 日')"
                  @click="selectDate(date)"
                >
                  {{ date.format('D') }}
                </button>
              </div>
            </div>

            <div class="mt-5 grid grid-cols-2 gap-3 border-t border-gray-100 pt-5">
              <label>
                <span class="mb-1.5 block text-sm font-medium text-gray-700">小時</span>
                <select
                  :value="draftHour"
                  class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  @change="updateHour"
                >
                  <option value="">請選擇</option>
                  <option v-for="option in hourOptions" :key="option" :value="option">{{ option }}</option>
                </select>
              </label>
              <label>
                <span class="mb-1.5 block text-sm font-medium text-gray-700">分鐘</span>
                <select
                  v-model="draftMinute"
                  class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="">請選擇</option>
                  <option v-for="option in minuteOptions" :key="option" :value="option">{{ option }}</option>
                </select>
              </label>
            </div>
          </div>

          <footer class="flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-gray-50 px-4 py-3 sm:px-5">
            <button v-if="!required && normalizedValue" type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="clearSelection">
              清除
            </button>
            <button type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="closePicker">
              取消
            </button>
            <button type="button" :disabled="!selectionComplete" class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-gray-300" @click="applySelection">
              套用時間
            </button>
          </footer>
        </section>
      </div>
    </Teleport>
  </div>
</template>
