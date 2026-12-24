<script setup lang="ts">
defineProps<{
  modelValue?: boolean
  label: string
  description?: string
  required?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const id = useId()
</script>

<template>
  <label
    :for="id"
    class="flex cursor-pointer items-start gap-3 rounded-lg border border-neutral-200 px-4 py-3 transition-colors hover:bg-neutral-50"
    :class="{ 'border-primary-200 bg-primary-50/30': modelValue }"
  >
    <input
      :id="id"
      type="checkbox"
      :checked="modelValue"
      class="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-neutral-300 text-primary-600 focus:ring-primary-500"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    />

    <div class="min-w-0">
      <span class="text-sm font-medium text-neutral-700">
        {{ label }}
        <span v-if="required" class="text-error">*</span>
      </span>
      <p v-if="description" class="mt-0.5 text-xs text-neutral-500">
        {{ description }}
      </p>
    </div>
  </label>
</template>
