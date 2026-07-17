<script setup lang="ts">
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

const dateInput = ref<HTMLInputElement | null>(null)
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

function updateValue(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}

function handleChange(event: Event) {
  updateValue(event)
  emit('change', event)
}

function openPicker() {
  if (props.disabled || !dateInput.value) return

  dateInput.value.focus({ preventScroll: true })

  if (typeof dateInput.value.showPicker === 'function') {
    dateInput.value.showPicker()
    return
  }

  dateInput.value.click()
}
</script>

<template>
  <div
    class="relative cursor-pointer rounded-lg border border-gray-300 bg-white transition focus-within:border-teal-500 focus-within:ring-1 focus-within:ring-teal-500"
    :class="[rootClass, { 'cursor-not-allowed bg-gray-100 opacity-70': disabled }]"
    @click="openPicker"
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
  </div>
</template>
