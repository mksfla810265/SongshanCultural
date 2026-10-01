<script setup lang="ts">
type SignatureUnit = {
  key: string
  label: string
}

const props = withDefaults(
  defineProps<{
    modelValue?: Record<string, string>
    units?: SignatureUnit[]
    disabledKeys?: string[]
    disabled?: boolean
    blocked?: boolean
    savedSignatures?: Record<string, boolean>
    savedAt?: Record<string, string | null>
    savingKey?: string | null
  }>(),
  {
    modelValue: () => ({}),
    units: () => [
      { key: 'applicant', label: '活動單位' },
      { key: 'venueOps', label: '場務單位' },
    ],
    disabledKeys: () => [],
    disabled: false,
    blocked: false,
    savedSignatures: () => ({}),
    savedAt: () => ({}),
    savingKey: null,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, string>]
  'save-signature': [key: string]
  'blocked': []
}>()

function isSaved(key: string) {
  return !!props.savedSignatures[key]
}

function isSignatureDisabled(key: string) {
  return props.disabled || props.disabledKeys.includes(key) || props.blocked || isSaved(key) || (!!props.savingKey && props.savingKey !== key)
}

function updateSignature(key: string, value: string) {
  if (isSignatureDisabled(key)) return
  emit('update:modelValue', {
    ...props.modelValue,
    [key]: value,
  })
}

async function saveSignature(key: string, value: string) {
  updateSignature(key, value)
  await nextTick()
  emit('save-signature', key)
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
    class="grid items-start gap-4"
    :class="units.length === 2
      ? 'md:grid-cols-2'
      : units.length === 4
        ? 'md:grid-cols-2 xl:grid-cols-4'
        : 'md:grid-cols-2 xl:grid-cols-3'"
  >
    <div
      v-for="unit in units"
      :key="unit.key"
      class="relative h-fit self-start rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <button
        v-if="blocked && !isSaved(unit.key) && !disabled"
        type="button"
        class="absolute inset-0 z-10 cursor-not-allowed rounded-xl"
        :aria-label="`${unit.label}簽名目前無法使用`"
        @click="emit('blocked')"
      />
      <SignaturePad
        :model-value="modelValue[unit.key] || ''"
        :label="`${unit.label}簽名`"
        :width="360"
        :height="160"
        fluid
        :disabled="isSignatureDisabled(unit.key)"
        :confirmed="isSaved(unit.key)"
        require-confirmation
        :saving="savingKey === unit.key"
        @save="saveSignature(unit.key, $event)"
      />

      <div
        v-if="isSaved(unit.key) || props.savingKey === unit.key || props.disabled"
        class="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3"
      >
        <LucideCheckCircle2 v-if="isSaved(unit.key)" class="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        <LucideLoader2 v-else-if="props.savingKey === unit.key" class="h-3.5 w-3.5 shrink-0 animate-spin text-teal-600" />
        <LucideCircleDashed v-else class="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span
          v-if="isSaved(unit.key)"
          class="text-xs font-medium text-emerald-700"
        >
          已於 {{ formatDateTime(savedAt[unit.key]) }} 上傳簽名
        </span>
        <span v-else-if="props.savingKey === unit.key" class="text-xs font-medium text-teal-700">
          正在儲存簽名…
        </span>
        <span v-else class="text-xs text-slate-500">
          尚未簽名
        </span>
      </div>
    </div>
  </div>
</template>
