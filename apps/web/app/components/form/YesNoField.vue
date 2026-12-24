<script setup lang="ts">
defineProps<{
  modelValue?: string
  label: string
  required?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const name = useId()
</script>

<template>
  <div class="space-y-2">
    <span class="block text-sm font-medium text-neutral-700">
      {{ label }}
      <span v-if="required" class="text-error">*</span>
    </span>

    <div class="flex gap-6">
      <label class="inline-flex cursor-pointer items-center gap-2">
        <input
          type="radio"
          :name="name"
          value="yes"
          :checked="modelValue === 'yes'"
          class="size-4 cursor-pointer border-neutral-300 text-primary-600 focus:ring-primary-500"
          @change="emit('update:modelValue', 'yes')"
        />
        <span class="text-sm text-neutral-700">是</span>
      </label>

      <label class="inline-flex cursor-pointer items-center gap-2">
        <input
          type="radio"
          :name="name"
          value="no"
          :checked="modelValue === 'no'"
          class="size-4 cursor-pointer border-neutral-300 text-primary-600 focus:ring-primary-500"
          @change="emit('update:modelValue', 'no')"
        />
        <span class="text-sm text-neutral-700">否</span>
      </label>
    </div>

    <!-- Conditional content when "yes" -->
    <div
      v-if="$slots.default"
      class="grid transition-all duration-300 ease-in-out"
      :class="modelValue === 'yes' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
    >
      <div class="overflow-hidden">
        <div class="pt-2 pl-6 border-l-2 border-primary-200">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>
