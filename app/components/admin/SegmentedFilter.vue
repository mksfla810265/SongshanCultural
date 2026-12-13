<script setup lang="ts" generic="T extends string">
const props = defineProps<{
  label: string
  name: string
  options: readonly { value: T, label: string, title?: string }[]
  hideLabel?: boolean
}>()
const model = defineModel<T>({ required: true })
const labelId = useId()
const columns = computed(() => `repeat(${props.options.length}, minmax(0, 1fr))`)
const selectedIndex = computed(() => props.options.findIndex(option => option.value === model.value))
</script>

<template>
  <div role="radiogroup" :aria-labelledby="labelId" class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
    <span :id="labelId" :class="hideLabel ? 'sr-only' : 'text-sm font-medium text-gray-700'">
      {{ label }}
    </span>
    <div
      class="relative isolate grid max-w-full grid-cols-(--segment-columns) overflow-hidden rounded-lg border border-gray-300 bg-gray-50 p-0.5"
      :style="{ '--segment-columns': columns }"
    >
      <div v-if="selectedIndex >= 0" aria-hidden="true" class="pointer-events-none absolute inset-0.5 grid grid-cols-(--segment-columns)">
        <div
          class="rounded-md bg-teal-700 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out"
          :style="{ transform: `translateX(${selectedIndex * 100}%)` }"
        />
      </div>
      <label v-for="option in options" :key="option.value" :title="option.title" class="relative cursor-pointer">
        <input v-model="model" type="radio" :name="name" :value="option.value" class="peer sr-only">
        <span class="block px-1 py-2 text-center text-xs font-medium whitespace-nowrap text-gray-700 hover:text-teal-800 peer-checked:text-white peer-checked:hover:text-white peer-focus-visible:underline peer-focus-visible:decoration-2 peer-focus-visible:underline-offset-4 motion-safe:transition-colors sm:px-2.5 sm:text-sm">
          {{ option.label }}
        </span>
      </label>
    </div>
  </div>
</template>
