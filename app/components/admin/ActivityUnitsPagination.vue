<script setup lang="ts">
defineProps<{
  page: number
  totalPages: number
  disabled?: boolean
}>()

const emit = defineEmits<{
  change: [page: number]
}>()
</script>

<template>
  <nav
    v-if="totalPages > 1"
    aria-label="活動單位列表分頁"
    class="flex flex-wrap items-center justify-center gap-3 border-t border-gray-100 px-5 py-4 text-sm sm:justify-end"
  >
    <button
      type="button"
      class="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
      :disabled="disabled || page <= 1"
      @click="emit('change', page - 1)"
    >
      <LucideChevronLeft class="h-4 w-4" />
      上一頁
    </button>
    <p class="text-gray-600" aria-live="polite">第 {{ page }} / {{ totalPages }} 頁</p>
    <button
      type="button"
      class="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
      :disabled="disabled || page >= totalPages"
      @click="emit('change', page + 1)"
    >
      下一頁
      <LucideChevronRight class="h-4 w-4" />
    </button>
  </nav>
</template>
