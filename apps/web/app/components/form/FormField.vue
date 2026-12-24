<script setup lang="ts">
import { useField } from 'vee-validate'

const props = defineProps<{
  label: string
  name: string
  required?: boolean
  helpText?: string
  errorText?: string
  accessKey?: string
}>()

const { errorMessage } = useField(() => props.name)
const displayError = computed(() => props.errorText ?? errorMessage.value)
const route = useRoute()
const applicationId = computed(() => route.params.id as string | undefined)
const editState = useApplicationEditState(applicationId)
const accessLocked = computed(() => Boolean(props.accessKey) && editState.isBlockLocked(props.accessKey))

function blockReadonlyInteraction(event: Event) {
  if (!accessLocked.value) return

  const target = event.target as HTMLElement | null
  if (!target) return
  if (event.type === 'dragover' || event.type === 'drop') {
    event.preventDefault()
    event.stopPropagation()
    return
  }
  if (target.closest('[data-readonly-allowed], a')) return

  const writeTarget = target.closest(
    'input:not([type="hidden"]), select, textarea, button, [role="button"], [data-readonly-block]',
  )
  if (!writeTarget) return

  event.preventDefault()
  event.stopPropagation()
  if ('stopImmediatePropagation' in event) event.stopImmediatePropagation()
}
</script>

<template>
  <div
    class="space-y-1.5"
    :class="{ 'form-access-readonly rounded-lg border border-amber-100 bg-amber-50/30 p-3': accessLocked }"
    @click.capture="blockReadonlyInteraction"
    @input.capture="blockReadonlyInteraction"
    @change.capture="blockReadonlyInteraction"
    @dragover.capture="blockReadonlyInteraction"
    @drop.capture="blockReadonlyInteraction"
  >
    <div v-if="label || $slots.action" class="flex items-start justify-between gap-3">
      <label
        v-if="label"
        :for="name"
        class="block text-sm font-medium text-neutral-700"
      >
        {{ label }}
        <span v-if="required" class="text-error">*</span>
        <span v-if="accessLocked" class="ml-2 inline-flex items-center gap-1 text-xs font-normal text-amber-700">
          <LucideLock class="size-3" />
          已鎖定
        </span>
      </label>

      <slot name="action" />
    </div>

    <slot />

    <p v-if="helpText && !displayError" class="text-xs text-neutral-500">
      {{ helpText }}
    </p>

    <p v-if="displayError" class="text-xs text-error">
      {{ displayError }}
    </p>
  </div>
</template>

<style scoped>
:deep(.form-access-readonly input:not([type="hidden"])),
:deep(.form-access-readonly select),
:deep(.form-access-readonly textarea) {
  pointer-events: none;
  background-color: rgb(249 250 251);
  color: rgb(75 85 99);
}

:deep(.form-access-readonly button:not([data-readonly-allowed])),
:deep(.form-access-readonly [role="button"]:not([data-readonly-allowed])),
:deep(.form-access-readonly [data-readonly-block]),
:deep(.form-access-readonly label:has(input:not([type="hidden"]))) {
  pointer-events: none;
}

:deep(.form-access-readonly button:not([data-readonly-allowed])) {
  opacity: 0.55;
}
</style>
