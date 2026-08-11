<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core'

defineOptions({ inheritAttrs: false })

export interface TimeRange {
  start: string
  end: string
}

const props = withDefaults(
  defineProps<{
    modelValue?: TimeRange
    required?: boolean
    disabled?: boolean
    minuteStep?: number
  }>(),
  {
    modelValue: () => ({ start: '', end: '' }),
    required: false,
    disabled: false,
    minuteStep: 1,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: TimeRange]
  'change': [value: TimeRange]
}>()

const attrs = useAttrs()
const pickerOpen = ref(false)
const draftStartHour = ref('')
const draftStartMinute = ref('')
const draftEndHour = ref('')
const draftEndMinute = ref('')
const errorMessage = ref('')
const hourOptions = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'))
const minuteOptions = computed(() => {
  const step = Number.isInteger(props.minuteStep) && props.minuteStep > 0 && props.minuteStep <= 60
    ? props.minuteStep
    : 1
  return Array.from({ length: Math.ceil(60 / step) }, (_, index) => String(index * step).padStart(2, '0'))
})
const triggerClass = computed(() => attrs.class)
const triggerAttrs = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})
const displayValue = computed(() => props.modelValue.start && props.modelValue.end
  ? `${props.modelValue.start} ～ ${props.modelValue.end}`
  : '選擇時間區間')
const draftStart = computed(() => draftStartHour.value && draftStartMinute.value
  ? `${draftStartHour.value}:${draftStartMinute.value}`
  : '')
const draftEnd = computed(() => draftEndHour.value && draftEndMinute.value
  ? `${draftEndHour.value}:${draftEndMinute.value}`
  : '')

function normalizeTime(value?: string | null) {
  const match = value?.match(/^(\d{2}):(\d{2})/)
  if (!match) return ''
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return ''
  return `${match[1]}:${match[2]}`
}

function openPicker() {
  if (props.disabled) return
  const start = normalizeTime(props.modelValue.start)
  const end = normalizeTime(props.modelValue.end)
  draftStartHour.value = start.slice(0, 2)
  draftStartMinute.value = start.slice(3, 5)
  draftEndHour.value = end.slice(0, 2)
  draftEndMinute.value = end.slice(3, 5)
  errorMessage.value = ''
  pickerOpen.value = true
}

function closePicker() {
  pickerOpen.value = false
}

function applySelection() {
  if (!draftStart.value || !draftEnd.value) {
    errorMessage.value = '請選擇開始與結束時間。'
    return
  }
  if (draftEnd.value < draftStart.value) {
    errorMessage.value = '結束時間不可早於開始時間。'
    return
  }

  const range = { start: draftStart.value, end: draftEnd.value }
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
      <span :class="modelValue.start && modelValue.end ? 'font-medium text-gray-900' : 'text-gray-400'">{{ displayValue }}</span>
      <LucideClock3 class="h-4 w-4 shrink-0 text-gray-400" />
    </button>

    <input v-if="required" class="sr-only" tabindex="-1" aria-hidden="true" required :value="modelValue.start && modelValue.end ? displayValue : ''">

    <Teleport to="body">
      <div v-if="pickerOpen" class="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/35 p-3 sm:p-6" @mousedown.self="closePicker">
        <section class="w-full max-w-lg rounded-2xl bg-white shadow-2xl" role="dialog" aria-modal="true" aria-label="選擇時間區間">
          <header class="flex items-center justify-between border-b border-gray-100 px-4 py-3 sm:px-5">
            <div>
              <h3 class="text-base font-bold text-gray-900">選擇時間區間</h3>
              <p class="mt-0.5 text-xs text-gray-500">開始與結束時間會在同一個視窗完成</p>
            </div>
            <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="關閉時間選擇" @click="closePicker">
              <LucideX class="h-5 w-5" />
            </button>
          </header>

          <div class="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
            <fieldset class="rounded-xl border border-gray-200 p-4">
              <legend class="px-1 text-sm font-semibold text-gray-800">開始時間</legend>
              <div class="grid grid-cols-2 gap-2">
                <label>
                  <span class="mb-1 block text-xs text-gray-500">時</span>
                  <select v-model="draftStartHour" class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" @change="errorMessage = ''">
                    <option value="">--</option>
                    <option v-for="hour in hourOptions" :key="hour" :value="hour">{{ hour }}</option>
                  </select>
                </label>
                <label>
                  <span class="mb-1 block text-xs text-gray-500">分</span>
                  <select v-model="draftStartMinute" class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" @change="errorMessage = ''">
                    <option value="">--</option>
                    <option v-for="minute in minuteOptions" :key="minute" :value="minute">{{ minute }}</option>
                  </select>
                </label>
              </div>
            </fieldset>

            <fieldset class="rounded-xl border border-gray-200 p-4">
              <legend class="px-1 text-sm font-semibold text-gray-800">結束時間</legend>
              <div class="grid grid-cols-2 gap-2">
                <label>
                  <span class="mb-1 block text-xs text-gray-500">時</span>
                  <select v-model="draftEndHour" class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" @change="errorMessage = ''">
                    <option value="">--</option>
                    <option v-for="hour in hourOptions" :key="hour" :value="hour">{{ hour }}</option>
                  </select>
                </label>
                <label>
                  <span class="mb-1 block text-xs text-gray-500">分</span>
                  <select v-model="draftEndMinute" class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" @change="errorMessage = ''">
                    <option value="">--</option>
                    <option v-for="minute in minuteOptions" :key="minute" :value="minute">{{ minute }}</option>
                  </select>
                </label>
              </div>
            </fieldset>

            <p v-if="errorMessage" class="text-sm text-rose-700 sm:col-span-2">{{ errorMessage }}</p>
          </div>

          <footer class="flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-gray-50 px-4 py-3 sm:px-5">
            <button v-if="!required && (modelValue.start || modelValue.end)" type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="clearSelection">清除</button>
            <button type="button" class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" @click="closePicker">取消</button>
            <button type="button" class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800" @click="applySelection">套用時間</button>
          </footer>
        </section>
      </div>
    </Teleport>
  </div>
</template>
