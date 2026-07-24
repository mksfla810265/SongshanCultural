<script setup lang="ts">
import { onClickOutside } from '@vueuse/core'
import dayjs, { type Dayjs } from 'dayjs'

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

const root = ref<HTMLElement | null>(null)
const dateInput = ref<HTMLInputElement | null>(null)
const pickerOpen = ref(false)
const visibleMonth = ref(dayjs().startOf('month'))
const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const inputAttrs = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})

function normalizeDate(value?: string | null) {
  if (!value) return ''

  const match = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (!match) return ''

  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
}

const normalizedValue = computed(() => normalizeDate(props.modelValue))
const displayValue = computed(() => {
  return normalizedValue.value.replaceAll('-', '/')
})
const hasAllowedDateRestriction = computed(() => Array.isArray(props.allowedDates))
const normalizedAllowedDates = computed(() => {
  return [...new Set((props.allowedDates ?? []).map(normalizeDate).filter(Boolean))].sort()
})
const allowedDateSet = computed(() => new Set(normalizedAllowedDates.value))
const calendarTitle = computed(() => visibleMonth.value.format('YYYY 年 M 月'))
const calendarDays = computed(() => {
  const firstDay = visibleMonth.value.startOf('month')
  const lastDay = visibleMonth.value.endOf('month')
  const gridStart = firstDay.subtract(firstDay.day(), 'day')
  const gridEnd = lastDay.add(6 - lastDay.day(), 'day')
  const dayCount = gridEnd.diff(gridStart, 'day') + 1
  return Array.from({ length: dayCount }, (_, index) => gridStart.add(index, 'day'))
})

function updateValue(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}

function handleChange(event: Event) {
  updateValue(event)
  emit('change', event)
}

function openPicker() {
  if (props.disabled) return

  if (hasAllowedDateRestriction.value) {
    if (!pickerOpen.value) {
      const initialDate = normalizedValue.value || normalizedAllowedDates.value[0]
      visibleMonth.value = dayjs(initialDate || undefined).startOf('month')
    }
    pickerOpen.value = !pickerOpen.value
    return
  }

  if (!dateInput.value) return

  dateInput.value.focus({ preventScroll: true })

  if (typeof dateInput.value.showPicker === 'function') {
    dateInput.value.showPicker()
    return
  }

  dateInput.value.click()
}

function shiftMonth(direction: -1 | 1) {
  visibleMonth.value = visibleMonth.value.add(direction, 'month')
}

function isAllowedDate(date: Dayjs) {
  return allowedDateSet.value.has(date.format('YYYY-MM-DD'))
}

function isSelectedDate(date: Dayjs) {
  return normalizedValue.value === date.format('YYYY-MM-DD')
}

function selectAllowedDate(date: Dayjs) {
  if (!isAllowedDate(date)) return
  const value = date.format('YYYY-MM-DD')
  emit('update:modelValue', value)
  emit('change', new Event('change'))
  pickerOpen.value = false
}

onClickOutside(root, () => {
  pickerOpen.value = false
})

watch(() => props.disabled, (disabled) => {
  if (disabled) pickerOpen.value = false
})
</script>

<template>
  <div
    ref="root"
    class="relative cursor-pointer rounded-lg border border-gray-300 bg-white transition focus-within:border-teal-500 focus-within:ring-1 focus-within:ring-teal-500"
    :class="[rootClass, { 'cursor-not-allowed bg-gray-100 opacity-70': disabled }]"
    :tabindex="hasAllowedDateRestriction && !disabled ? 0 : undefined"
    :role="hasAllowedDateRestriction ? 'button' : undefined"
    :aria-expanded="hasAllowedDateRestriction ? pickerOpen : undefined"
    :aria-haspopup="hasAllowedDateRestriction ? 'dialog' : undefined"
    @click="openPicker"
    @keydown.enter.prevent="openPicker"
    @keydown.space.prevent="openPicker"
    @keydown.esc.stop="pickerOpen = false"
  >
    <input
      type="text"
      :value="displayValue"
      :placeholder="placeholder"
      :disabled="disabled"
      readonly
      tabindex="-1"
      aria-hidden="true"
      class="pointer-events-none w-full rounded-[inherit] bg-transparent py-2.5 pl-3 pr-10 text-sm text-gray-900 outline-none placeholder:text-gray-400"
    />
    <LucideCalendarDays class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
    <input
      v-if="!hasAllowedDateRestriction"
      ref="dateInput"
      v-bind="inputAttrs"
      :id="id"
      :name="name"
      type="date"
      :value="normalizedValue"
      :min="normalizeDate(min) || undefined"
      :max="normalizeDate(max) || undefined"
      :required="required"
      :disabled="disabled"
      class="pointer-events-none absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      @input="updateValue"
      @change="handleChange"
      @click.stop
      @focus="emit('focus', $event)"
      @blur="emit('blur', $event)"
    />
    <input v-else :name="name" type="hidden" :value="normalizedValue" />

    <div
      v-if="hasAllowedDateRestriction && pickerOpen"
      class="absolute left-0 top-full z-30 mt-2 w-[min(20rem,calc(100vw-3rem))] cursor-default overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl"
      role="dialog"
      aria-label="選擇日期"
      @click.stop
    >
      <div class="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-3 py-2.5">
        <button type="button" class="rounded-lg p-1.5 text-gray-500 hover:bg-white hover:text-teal-700" aria-label="上一個月" @click="shiftMonth(-1)">
          <LucideChevronLeft class="h-4 w-4" />
        </button>
        <p class="text-sm font-bold text-gray-800">{{ calendarTitle }}</p>
        <button type="button" class="rounded-lg p-1.5 text-gray-500 hover:bg-white hover:text-teal-700" aria-label="下一個月" @click="shiftMonth(1)">
          <LucideChevronRight class="h-4 w-4" />
        </button>
      </div>

      <div class="grid grid-cols-7 px-2 pt-2 text-center text-[11px] font-semibold text-gray-400">
        <span v-for="label in ['日', '一', '二', '三', '四', '五', '六']" :key="label" class="py-1">週{{ label }}</span>
      </div>

      <div class="grid grid-cols-7 gap-0.5 p-2 pt-1">
        <button
          v-for="date in calendarDays"
          :key="date.format('YYYY-MM-DD')"
          type="button"
          :disabled="!isAllowedDate(date)"
          class="relative flex h-9 items-center justify-center rounded-lg text-xs font-semibold transition"
          :class="[
            isSelectedDate(date)
              ? 'bg-teal-700 text-white ring-2 ring-teal-200'
              : isAllowedDate(date)
                ? 'bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-300 hover:bg-teal-100'
                : date.isSame(visibleMonth, 'month') ? 'cursor-not-allowed text-gray-300' : 'cursor-not-allowed text-gray-200',
          ]"
          @click="selectAllowedDate(date)"
        >
          {{ date.format('D') }}
          <span v-if="isAllowedDate(date) && !isSelectedDate(date)" class="absolute bottom-0.5 h-1 w-1 rounded-full bg-teal-600" />
        </button>
      </div>

      <div v-if="normalizedAllowedDates.length" class="border-t border-gray-100 bg-gray-50 p-2.5">
        <p class="mb-1.5 text-[11px] font-semibold text-gray-500">目前可新增日期</p>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="date in normalizedAllowedDates"
            :key="date"
            type="button"
            class="rounded-lg border border-teal-200 bg-white px-2 py-1.5 text-xs font-bold text-teal-700 hover:bg-teal-50"
            @click="selectAllowedDate(dayjs(date))"
          >
            {{ date.replaceAll('-', '/') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
