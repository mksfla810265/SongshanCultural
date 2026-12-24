<script setup lang="ts">
withDefaults(
  defineProps<{
    visible: boolean
    animate?: boolean
  }>(),
  {
    animate: true,
  },
)
</script>

<template>
  <div
    v-if="!animate"
    v-show="visible"
  >
    <slot />
  </div>

  <div
    v-else
    class="grid transition-all duration-300 ease-in-out"
    :class="visible ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
  >
    <div class="overflow-hidden">
      <slot />
    </div>
  </div>
</template>
