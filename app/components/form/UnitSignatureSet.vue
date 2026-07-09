<script setup lang="ts">
type SignatureUnit = {
  key: string
  label: string
}

const props = withDefaults(
  defineProps<{
    modelValue?: Record<string, string>
    units?: SignatureUnit[]
  }>(),
  {
    modelValue: () => ({}),
    units: () => [
      { key: 'applicant', label: '活動單位' },
      { key: 'operations', label: '維運單位' },
      { key: 'venueOps', label: '場務單位' },
    ],
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, string>]
}>()

function updateSignature(key: string, value: string) {
  emit('update:modelValue', {
    ...props.modelValue,
    [key]: value,
  })
}
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-3">
    <div
      v-for="unit in units"
      :key="unit.key"
      class="rounded-lg border border-gray-200 bg-white p-4"
    >
      <SignaturePad
        :model-value="modelValue[unit.key] || ''"
        :label="`${unit.label}簽名`"
        :width="360"
        :height="160"
        @update:model-value="updateSignature(unit.key, $event)"
      />
    </div>
  </div>
</template>
