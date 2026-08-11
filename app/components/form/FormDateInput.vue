<script setup lang="ts">
import dayjs, { type Dayjs } from 'dayjs'
import { onKeyStroke } from '@vueuse/core'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    modelValue?: string | null
    id?: string
    name?: string
    min?: string
    max?: string
    required?: boolean
    disabled?: boolean
    placeholder?: string
    allowedDates?: string[]
  }>(),
  {
    modelValue: '',
    required: false,
    disabled: false,
    placeholder: 'yyyy/mm/dd',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'change': [event: Event]
  'focus': [event: FocusEvent]
  'blur': [event: FocusEvent]
}>()

const attrs = useAttrs()
const pickerOpen = ref(false)
const visibleMonth = ref(dayjs().startOf('month'))
const weekdays = ['日', '一', '二', '三', '四', '五', '六']

const triggerClass = computed(() => attrs.class)
const triggerAttrs = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})
const normalizedValue = computed(() => normalizeDate(props.modelValue))
const displayValue = computed(() => normalizedValue.value.replaceAll('-', '/'))
const normalizedAllowedDates = computed(() => {
  if (!Array.isArray(props.allowedDates)) return null
  return [...new Set(props.allowedDates.map(normalizeDate).filter(Boolean))].sort()
})
const allowedDateSet = computed(() => new Set(normalizedAllowedDates.value ?? []))

function normalizeDate(value?: string | null) {
  if (!value) return ''

  const match = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (!match) return ''

  const [, year, month, date] = match
  if (!year || !month || !date) return ''
  return `${year}-${month.padStart(2, '0')}-${date.padStart(2, '0')}`
}

function calendarDays(month: Dayjs): Array<Dayjs | null> {
  const firstDay = month.startOf('month')
  const cells: Array<Dayjs | null> = [
    ...Array.from({ length: firstDay.day() }, () => null),
    ...Array.from({ length: month.daysInMonth() }, (_, index) => firstDay.add(index, 'day')),
  ]
  return [...cells, ...Array.from({ length: 42 - cells.length }, () => null)]
}

function isSelectable(date: Dayjs) {
  const value = date.format('YYYY-MM-DD')
  const min = normalizeDate(props.min)
  const max = normalizeDate(props.max)
  if ((min && value < min) || (max && value > max)) return false
  return normalizedAllowedDates.value === null || allowedDateSet.value.has(value)
}

function initialVisibleMonth() {
  if (normalizedValue.value) return dayjs(normalizedValue.value).startOf('month')
  if (normalizedAllowedDates.value?.length) return dayjs(normalizedAllowedDates.value[0]).startOf('month')

  let initial = dayjs().startOf('day')
  const min = normalizeDate(props.min)
  const max = normalizeDate(props.max)
  if (min && initial.format('YYYY-MM-DD') < min) initial = dayjs(min)
  if (max && initial.format('YYYY-MM-DD') > max) initial = dayjs(max)
  return initial.startOf('month')
}

function openPicker() {
  if (props.disabled) return
  visibleMonth.value = initialVisibleMonth()
  pickerOpen.value = true
}

function closePicker() {
  pickerOpen.value = false
}

function selectDate(date: Dayjs) {
  if (!isSelectable(date)) return
  emit('update:modelValue', date.format('YYYY-MM-DD'))
  emit('change', new Event('change'))
  closePicker()
}

function clearDate() {
  emit('update:modelValue', '')
  emit('change', new Event('change'))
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
      :id="id"
      type="button"
      :disabled="disabled"
      :aria-expanded="pickerOpen"
      aria-haspopup="dialog"
      class="flex w-full items-center justify-between gap-3 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-left text-sm transition hover:border-teal-400 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:opacity-70"
      :class="triggerClass"
      @focus="emit('focus', $event)"
      @blur="emit('blur', $event)"
      @click="openPicker"
    >
      <span :class="normalizedValue ? 'font-medium text-gray-900' : 'text-gray-400'">
        {{ displayValue || placeholder }}
      </span>
      <LucideCalendarDays class="h-4 w-4 shrink-0 text-gray-400" />
    </button>

    <input :name="name" type="hidden" :value="normalizedValue">
    <input v-if="required" class="sr-only" tabindex="-1" aria-hidden="true" required :value="normalizedValue">

    <Teleport to="body">
      <div
        v-if="pickerOpen"
        class="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/35 p-3 sm:p-6"
        @mousedown.self="closePicker"
      >
        <section
          class="max-h-[calc(100vh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]"
          role="dialog"
          aria-modal="true"
          aria-label="選擇日期"
        >
          <header class="flex items-center justify-between border-b border-gray-100 px-4 py-3 sm:px-5">
            <div>
              <h3 class="text-base font-bold text-gray-900">選擇日期</h3>
              <p class="mt-0.5 text-xs text-gray-500">{{ displayValue || '尚未選擇日期' }}</p>
            </div>
            <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="關閉日期選擇" @click="closePicker">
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
                  :disabled="!isSelectable(date)"
                  class="relative flex h-9 w-9 items-center justify-center rounded-full text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-teal-300 disabled:cursor-not-allowed disabled:text-gray-300"
                  :class="normalizedValue === date.format('YYYY-MM-DD')
                    ? 'bg-teal-700 text-white shadow-sm hover:bg-teal-800 disabled:text-white'
                    : isSelectable(date) ? 'text-gray-800 hover:bg-teal-50 hover:text-teal-800' : ''"
                  :aria-label="date.format('YYYY 年 M 月 D 日')"
                  @click="selectDate(date)"
                >
                  {{ date.format('D') }}
                  <span v-if="normalizedAllowedDates?.length && isSelectable(date) && normalizedValue !== date.format('YYYY-MM-DD')" class="absolute bottom-0.5 h-1 w-1 rounded-full bg-teal-600" />
                </button>
              </div>
            </div>
          </div>

          <footer class="flex justify-end gap-2 border-t border-gray-100 bg-gray-50 px-4 py-3 sm:px-5">
            <button v-if="!required && normalizedValue" type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="clearDate">
              清除
            </button>
            <button type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="closePicker">
              取消
            </button>
          </footer>
        </section>
      </div>
    </Teleport>
  </div>
</template>
