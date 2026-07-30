<script setup lang="ts">
import FormDateInput from '~/components/form/FormDateInput.vue'

const props = withDefaults(
  defineProps<{
    modelValue?: string | null
    required?: boolean
    disabled?: boolean
    allowedHours?: number[]
    allowedMinutesByHour?: Partial<Record<number, number[]>>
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

const date = ref('')
const hour = ref('')
const minute = ref('')

const hourOptions = computed(() => {
  const hours = props.allowedHours ?? Array.from({ length: 24 }, (_, index) => index)

  return [...new Set(hours)]
    .filter(hourValue => Number.isInteger(hourValue) && hourValue >= 0 && hourValue <= 23)
    .sort((first, second) => first - second)
    .map(hourValue => hourValue.toString().padStart(2, '0'))
})

function getMinuteOptions(hourValue: string) {
  const numericHour = Number(hourValue)
  const configuredMinutes = Number.isInteger(numericHour)
    ? props.allowedMinutesByHour?.[numericHour]
    : undefined
  const minutes = configuredMinutes ?? [0, 30]

  return [...new Set(minutes)]
    .filter(minuteValue => Number.isInteger(minuteValue) && minuteValue >= 0 && minuteValue <= 59)
    .sort((first, second) => first - second)
    .map(minuteValue => minuteValue.toString().padStart(2, '0'))
}

const minuteOptions = computed(() => getMinuteOptions(hour.value))

watch(
  () => props.modelValue,
  (value) => {
    const match = value?.trim().replace(' ', 'T').match(
      /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/,
    )

    date.value = match?.[1] ?? ''
    hour.value = match?.[2] ?? ''
    minute.value = match && getMinuteOptions(hour.value).includes(match[3]) ? match[3] : ''
  },
  { immediate: true },
)

function commitValue() {
  if (
    date.value
    && hourOptions.value.includes(hour.value)
    && minuteOptions.value.includes(minute.value)
  ) {
    emit('update:modelValue', `${date.value}T${hour.value}:${minute.value}`)
  }
}

function updateDate(value: string) {
  date.value = value
  if (!value) emit('update:modelValue', '')
  else commitValue()
}

function updateHour(event: Event) {
  hour.value = (event.target as HTMLSelectElement).value

  if (minute.value && !minuteOptions.value.includes(minute.value)) {
    minute.value = ''
  }

  if (!hour.value) emit('update:modelValue', '')
  else commitValue()
}

function updateMinute(event: Event) {
  minute.value = (event.target as HTMLSelectElement).value
  if (!minute.value) emit('update:modelValue', '')
  else commitValue()
}
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] gap-2">
    <FormDateInput
      :model-value="date"
      :required="required"
      :disabled="disabled"
      class="min-w-0"
      @update:model-value="updateDate"
    />

    <select
      :value="hour"
      :required="required"
      :disabled="disabled"
      aria-label="時"
      class="min-w-0 rounded-lg border border-gray-300 bg-white px-2 py-2.5 text-sm text-gray-900 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:cursor-not-allowed disabled:bg-gray-100"
      @change="updateHour"
    >
      <option value="">時</option>
      <option v-for="option in hourOptions" :key="option" :value="option">
        {{ option }}
      </option>
    </select>

    <select
      :value="minute"
      :required="required"
      :disabled="disabled"
      aria-label="分"
      class="min-w-0 rounded-lg border border-gray-300 bg-white px-2 py-2.5 text-sm text-gray-900 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:cursor-not-allowed disabled:bg-gray-100"
      @change="updateMinute"
    >
      <option value="">分</option>
      <option v-for="option in minuteOptions" :key="option" :value="option">
        {{ option }}
      </option>
    </select>
  </div>
</template>
