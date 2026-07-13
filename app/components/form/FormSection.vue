<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    title: string
    description?: string
    defaultOpen?: boolean
    collapsible?: boolean
    completionPercent?: number
  }>(),
  {
    defaultOpen: true,
    collapsible: true,
  },
)

const isOpen = ref(props.defaultOpen)

function toggle() {
  if (!props.collapsible) return
  isOpen.value = !isOpen.value
}

const badgeClasses = computed(() => {
  if (props.completionPercent == null) return ''
  return props.completionPercent >= 100
    ? 'bg-success/10 text-success'
    : 'bg-secondary-100 text-secondary-700'
})
</script>

<template>
  <div class="rounded-xl border border-neutral-200 bg-white shadow-card">
    <button
      type="button"
      data-readonly-allowed
      class="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-neutral-50"
      :class="{ 'cursor-default hover:bg-white': !collapsible }"
      @click="toggle"
    >
      <div class="flex items-center gap-3">
        <h3 class="text-base font-semibold text-neutral-800">{{ title }}</h3>
        <span
          v-if="completionPercent != null"
          class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
          :class="badgeClasses"
        >
          {{ completionPercent }}%
        </span>
      </div>

      <LucideChevronDown
        v-if="collapsible"
        class="size-5 text-neutral-400 transition-transform duration-200"
        :class="{ 'rotate-180': isOpen }"
      />
    </button>

    <p
      v-if="description && isOpen"
      class="border-t border-neutral-100 px-5 pt-3 text-sm text-neutral-500"
    >
      {{ description }}
    </p>

    <div
      class="grid transition-all duration-300 ease-in-out"
      :class="isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
    >
      <div class="overflow-hidden">
        <div class="space-y-5 px-5 pb-5 pt-4">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>
