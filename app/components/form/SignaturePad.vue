<script setup lang="ts">
const props = withDefaults(defineProps<{
  modelValue?: string
  width?: number
  height?: number
  label?: string
  disabled?: boolean
  confirmed?: boolean
  requireConfirmation?: boolean
  saving?: boolean
  fluid?: boolean
  compact?: boolean
}>(), {
  modelValue: '',
  width: 400,
  height: 200,
  label: '簽名',
  disabled: false,
  confirmed: false,
  requireConfirmation: false,
  saving: false,
  fluid: false,
  compact: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'save': [value: string]
}>()

const modalOpen = ref(false)
const showSignatureFile = computed(() => {
  if (!props.modelValue) return false
  return !props.requireConfirmation || props.confirmed
})
const fieldStyle = computed(() => ({
  width: '100%',
  maxWidth: props.fluid ? undefined : `${props.width}px`,
}))

function openModal() {
  if (props.disabled || props.saving) return
  modalOpen.value = true
}

function saveSignature(value: string) {
  emit('update:modelValue', value)
  emit('save', value)
  modalOpen.value = false
}
</script>

<template>
  <div class="w-full space-y-2">
    <label v-if="label && !compact" class="block text-sm font-semibold text-slate-700">
      {{ label }}
    </label>

    <div
      v-if="showSignatureFile"
      class="overflow-hidden rounded-xl border border-emerald-200 bg-white shadow-sm"
      :style="fieldStyle"
    >
      <div class="flex items-center justify-between gap-3 border-b border-emerald-100 bg-emerald-50/80 px-4 py-2.5">
        <span class="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800">
          <span class="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100">
            <LucideFileCheck2 class="h-4 w-4" />
          </span>
          簽名檔
        </span>
        <span class="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">已完成</span>
      </div>
      <div class="flex items-center justify-center bg-white px-4 py-3" :style="{ minHeight: `${Math.min(height, 136)}px` }">
        <img
          :src="modelValue"
          :alt="`${label}簽名檔`"
          class="max-h-28 max-w-full object-contain"
        />
      </div>
    </div>

    <div
      v-else-if="disabled && !compact"
      class="flex min-h-20 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-400"
      :style="fieldStyle"
    >
      <LucidePenOff class="h-4 w-4" />
      尚未簽名
    </div>

    <button
      v-else
      type="button"
      class="group flex items-center rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-white text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
      :class="compact ? 'min-h-0 justify-center gap-1.5 px-1.5 py-2' : 'min-h-20 gap-3 px-4 py-3'"
      :style="fieldStyle"
      :aria-label="compact ? label : undefined"
      :disabled="saving || disabled"
      @click="openModal"
    >
      <span
        class="flex shrink-0 items-center justify-center bg-teal-700 text-white shadow-sm transition-colors group-hover:bg-teal-800"
        :class="compact ? 'h-7 w-7 rounded-lg' : 'h-11 w-11 rounded-xl'"
      >
        <LucideLoader2 v-if="saving" class="animate-spin" :class="compact ? 'h-4 w-4' : 'h-5 w-5'" />
        <LucidePenLine v-else :class="compact ? 'h-4 w-4' : 'h-5 w-5'" />
      </span>
      <span :class="compact ? 'shrink-0' : 'min-w-0 flex-1'">
        <span class="block text-sm font-bold text-teal-900">{{ saving ? '儲存中' : compact ? '簽名' : '開始簽名' }}</span>
        <span v-if="!compact" class="mt-0.5 block text-xs font-normal text-slate-500">
          {{ saving ? '請稍候，完成後將顯示簽名檔' : '開啟全螢幕簽名板' }}
        </span>
      </span>
      <LucideChevronRight v-if="!saving && !compact" class="h-5 w-5 shrink-0 text-teal-500 transition-transform group-hover:translate-x-0.5" />
    </button>

    <SignatureCaptureModal
      :open="modalOpen"
      :label="label"
      :initial-value="modelValue"
      @close="modalOpen = false"
      @save="saveSignature"
    />
  </div>
</template>
