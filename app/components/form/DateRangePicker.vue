<script setup lang="ts">
import FormDateInput from '~/components/form/FormDateInput.vue'

export interface DateRange {
  start: string
  end: string
}

const props = withDefaults(
  defineProps<{
    modelValue?: DateRange
    label?: string
  }>(),
  {
    modelValue: () => ({ start: '', end: '' }),
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: DateRange]
}>()

const error = ref('')

function onStartChange(e: Event) {
  const val = (e.target as HTMLInputElement).value
  const updated = { ...props.modelValue, start: val }
  validate(updated)
  emit('update:modelValue', updated)
}

function onEndChange(e: Event) {
  const val = (e.target as HTMLInputElement).value
  const updated = { ...props.modelValue, end: val }
  validate(updated)
  emit('update:modelValue', updated)
}

function validate(range: DateRange) {
  if (range.start && range.end && range.end < range.start) {
    error.value = '結束日期不可早於開始日期'
  }
  else {
    error.value = ''
  }
}
</script>

<template>
  <fieldset class="space-y-2">
    <legend v-if="label" class="mb-1 block text-sm font-medium text-neutral-700">
      {{ label }}
    </legend>

    <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div class="flex-1 space-y-1">
        <label class="text-xs text-neutral-500">開始日期</label>
        <FormDateInput
          :model-value="modelValue.start"
          class="w-full"
          @change="onStartChange"
        />
      </div>

      <LucideArrowRight class="mt-5 hidden size-4 shrink-0 text-neutral-400 sm:block" />

      <div class="flex-1 space-y-1">
        <label class="text-xs text-neutral-500">結束日期</label>
        <FormDateInput
          :model-value="modelValue.end"
          :min="modelValue.start || undefined"
          class="w-full"
          @change="onEndChange"
        />
      </div>
    </div>

    <p v-if="error" class="text-xs text-error">
      {{ error }}
    </p>
  </fieldset>
</template>
