<script setup lang="ts">
import { formatPowerSignedAt, powerSignatureSlots } from '#shared/utils/power-signatures'
import type { PowerRecord, PowerSignatureInput, PowerSignatureSlot } from '#shared/utils/power-signatures'

const props = defineProps<{
  records: PowerRecord[]
  disabled?: boolean
  busy?: boolean
  saving?: PowerSignatureSlot['id']
  deviceLabel?: string
}>()

const emit = defineEmits<{ save: [input: PowerSignatureInput] }>()

const slots = computed(() => powerSignatureSlots.map((slot) => {
  const record = props.records.find(record => record.mode === slot.mode)
  return {
    slot,
    signature: record?.[slot.key],
    savedAt: record?.signatureSavedAt?.[slot.key],
  }
}))
const signedCount = computed(() => slots.value.filter(entry => entry.signature).length)
</script>

<template>
  <div>
    <div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h4 class="text-sm font-semibold text-slate-900">接拆電簽名</h4>
      <p class="text-xs font-medium tabular-nums" :class="signedCount === slots.length ? 'text-emerald-700' : 'text-slate-500'">
        {{ signedCount }} / {{ slots.length }} 已簽名
      </p>
    </div>

    <div class="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
      <div
        v-for="{ slot, signature, savedAt } in slots"
        :key="slot.id"
        class="flex min-w-0 flex-col gap-2 rounded-lg border border-slate-200 bg-white p-2"
      >
        <p class="text-xs font-semibold leading-4 text-slate-700" :class="{ 'flex-1': signature || disabled }">{{ slot.label }}</p>
        <template v-if="signature">
          <SignaturePreview
            rotate-portrait
            :signature="signature"
            :alt="`${slot.label}簽名檔`"
            class="aspect-[2/1] rounded-md border border-emerald-100 bg-white"
          />
          <time v-if="savedAt" :datetime="savedAt" class="text-xs text-emerald-700">{{ formatPowerSignedAt(savedAt) }}</time>
          <span v-else class="text-xs text-emerald-700">已簽名，無時間紀錄</span>
        </template>
        <p v-else-if="disabled" class="rounded-md bg-slate-50 p-2 text-center text-xs text-slate-500">尚未簽名</p>
        <SignaturePad
          v-else
          class="my-auto"
          :label="`${deviceLabel ? `${deviceLabel}｜` : ''}${slot.label}簽名`"
          compact
          fluid
          :disabled="busy"
          :saving="saving === slot.id"
          @save="emit('save', { slot, signature: $event })"
        />
      </div>
    </div>
  </div>
</template>

