<script setup lang="ts">
type SignatureUnit = {
  key: string
  label: string
}

const props = withDefaults(
  defineProps<{
    modelValue?: Record<string, string>
    units?: SignatureUnit[]
    disabled?: boolean
    savedSignatures?: Record<string, boolean>
    savedAt?: Record<string, string | null>
    savingKey?: string | null
  }>(),
  {
    modelValue: () => ({}),
    units: () => [
      { key: 'applicant', label: '活動單位' },
      { key: 'operations', label: '維運單位' },
      { key: 'venueOps', label: '場務單位' },
    ],
    disabled: false,
    savedSignatures: () => ({}),
    savedAt: () => ({}),
    savingKey: null,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, string>]
  'save-signature': [key: string]
}>()

function isSaved(key: string) {
  return !!props.savedSignatures[key]
}

function isSignatureDisabled(key: string) {
  return props.disabled || isSaved(key)
}

function updateSignature(key: string, value: string) {
  if (isSignatureDisabled(key)) return
  emit('update:modelValue', {
    ...props.modelValue,
    [key]: value,
  })
}

function clearSignature(key: string) {
  updateSignature(key, '')
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '-'
  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}
</script>

<template>
  <div
    class="grid gap-4"
    :class="units.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'"
  >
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
        :disabled="isSignatureDisabled(unit.key)"
        :show-clear="false"
        @update:model-value="updateSignature(unit.key, $event)"
      />

      <div class="mt-3 flex flex-wrap items-center gap-2">
        <template v-if="!props.disabled && !isSaved(unit.key)">
          <button
            type="button"
            :disabled="!modelValue[unit.key] || !!savingKey"
            class="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
            @click="clearSignature(unit.key)"
          >
            <LucideTrash2 class="size-3.5" />
            清除
          </button>

          <button
            type="button"
            :disabled="!modelValue[unit.key] || !!savingKey"
            class="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            @click="emit('save-signature', unit.key)"
          >
            <LucideLoader2
              v-if="savingKey === unit.key"
              class="size-3.5 animate-spin"
            />
            <LucideSave
              v-else
              class="size-3.5"
            />
            儲存
          </button>

          <span class="text-xs text-gray-400">
            尚未儲存
          </span>
        </template>

        <span
          v-else-if="isSaved(unit.key)"
          class="text-xs font-medium text-green-700"
        >
          已於 {{ formatDateTime(savedAt[unit.key]) }} 上傳簽名
        </span>

        <span v-else class="text-xs text-gray-500">
          尚未簽名
        </span>
      </div>
    </div>
  </div>
</template>
