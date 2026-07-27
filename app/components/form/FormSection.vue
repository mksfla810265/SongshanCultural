<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    title: string
    description?: string
    defaultOpen?: boolean
    collapsible?: boolean
    completionPercent?: number
    accessKey?: string
    required?: boolean
  }>(),
  {
    defaultOpen: true,
    collapsible: true,
  },
)

const isOpen = ref(props.defaultOpen)
const route = useRoute()
const applicationId = computed(() => route.params.id as string | undefined)
const editState = useApplicationEditState(applicationId)
const accessLocked = computed(() => Boolean(props.accessKey) && editState.isBlockLocked(props.accessKey))
const isApplicantPage = computed(() => route.path.startsWith('/apply/'))
const isRulesPage = computed(() => /^\/apply\/[^/]+\/rules\/?$/.test(route.path))
const isCollapsible = computed(() =>
  props.collapsible && (!isApplicantPage.value || isRulesPage.value),
)
const isContentOpen = computed(() => !isCollapsible.value || isOpen.value)

function toggle() {
  if (!isCollapsible.value) return
  isOpen.value = !isOpen.value
}

const badgeClasses = computed(() => {
  if (props.completionPercent == null) return ''
  return props.completionPercent >= 100
    ? 'bg-success/10 text-success'
    : 'bg-secondary-100 text-secondary-700'
})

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
  <div class="rounded-xl border border-neutral-200 bg-white shadow-card">
    <button
      type="button"
      data-readonly-allowed
      class="flex w-full items-center justify-between px-5 py-4 text-left transition-colors"
      :class="[
        isCollapsible ? 'cursor-pointer hover:bg-neutral-50' : 'cursor-default',
        isCollapsible && !isContentOpen ? 'rounded-xl' : 'rounded-t-xl',
      ]"
      @click="toggle"
    >
      <div class="flex items-center gap-3">
        <h3 class="text-base font-semibold text-neutral-800">
          {{ title }}<span v-if="required" class="text-error">*</span>
        </h3>
        <span
          v-if="accessLocked"
          class="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700"
        >
          <LucideLock class="size-3" />
          已鎖定
        </span>
        <span
          v-if="completionPercent != null"
          class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
          :class="badgeClasses"
        >
          {{ completionPercent }}%
        </span>
      </div>

      <LucideChevronDown
        v-if="isCollapsible"
        class="size-5 text-neutral-400 transition-transform duration-200"
        :class="{ 'rotate-180': isOpen }"
      />
    </button>

    <p
      v-if="description && isContentOpen"
      class="border-t border-neutral-100 px-5 pt-3 text-sm text-neutral-500"
    >
      {{ description }}
    </p>

    <div
      class="grid transition-all duration-300 ease-in-out"
      :class="isContentOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
    >
      <div class="overflow-hidden">
        <div
          class="space-y-5 px-5 pb-5 pt-4"
          :class="{ 'form-access-readonly': accessLocked }"
          @click.capture="blockReadonlyInteraction"
          @input.capture="blockReadonlyInteraction"
          @change.capture="blockReadonlyInteraction"
          @submit.capture="blockReadonlyInteraction"
          @dragover.capture="blockReadonlyInteraction"
          @drop.capture="blockReadonlyInteraction"
        >
          <slot />
        </div>
      </div>
    </div>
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

:deep(.form-access-readonly input[type="checkbox"]),
:deep(.form-access-readonly input[type="radio"]) {
  opacity: 0.65;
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
