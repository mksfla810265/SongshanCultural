<script setup lang="ts">
import { useField } from 'vee-validate'

const props = defineProps<{
  label: string
  name: string
  required?: boolean
  helpText?: string
}>()

const { errorMessage } = useField(() => props.name)
</script>

<template>
  <div class="space-y-1.5">
    <label
      v-if="label"
      :for="name"
      class="block text-sm font-medium text-neutral-700"
    >
      {{ label }}
      <span v-if="required" class="text-error">*</span>
    </label>

    <slot />

    <p v-if="helpText && !errorMessage" class="text-xs text-neutral-500">
      {{ helpText }}
    </p>

    <p v-if="errorMessage" class="text-xs text-error">
      {{ errorMessage }}
    </p>
  </div>
</template>
