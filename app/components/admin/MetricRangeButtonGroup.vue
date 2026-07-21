<script setup lang="ts">
import type { MetricHistoryPreset, MetricHistoryRange } from '~/composables/useMetricHistoryRange'

defineProps<{
  modelValue: MetricHistoryRange
  options: Array<{ label: string, value: MetricHistoryPreset }>
  ariaLabel?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: MetricHistoryRange]
  'custom': []
}>()
</script>

<template>
  <div class="max-w-full overflow-x-auto">
    <div
      role="group"
      class="inline-flex min-w-max rounded-lg border border-gray-300 bg-white p-0.5"
      :aria-label="ariaLabel || '圖表查詢期間'"
    >
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-1"
        :class="modelValue === option.value
          ? 'bg-teal-700 text-white shadow-sm'
          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'"
        :aria-pressed="modelValue === option.value"
        @click="emit('update:modelValue', option.value)"
      >
        {{ option.label }}
      </button>
      <button
        type="button"
        class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-1"
        :class="modelValue === 'custom'
          ? 'bg-teal-700 text-white shadow-sm'
          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'"
        :aria-pressed="modelValue === 'custom'"
        @click="emit('custom')"
      >
        自訂
      </button>
    </div>
  </div>
</template>
