<script setup lang="ts">
const props = defineProps<{
  open: boolean
  initialMonth: string
}>()

const emit = defineEmits<{
  close: []
  apply: [month: string]
}>()

const now = new Date()
const visibleYear = ref(now.getFullYear())
const selectedMonth = ref(now.getMonth() + 1)
const months = Array.from({ length: 12 }, (_, index) => index + 1)

watch(
  () => props.open,
  (open) => {
    if (!open) return

    const match = props.initialMonth.match(/^(\d{4})-(\d{2})$/)
    visibleYear.value = match ? Number(match[1]) : now.getFullYear()
    selectedMonth.value = match ? Number(match[2]) : now.getMonth() + 1
  },
)

function shiftYear(direction: -1 | 1) {
  visibleYear.value = Math.min(2100, Math.max(2000, visibleYear.value + direction))
}

function applyMonth() {
  emit('apply', `${visibleYear.value}-${String(selectedMonth.value).padStart(2, '0')}`)
}

function selectCurrentMonth() {
  visibleYear.value = now.getFullYear()
  selectedMonth.value = now.getMonth() + 1
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) emit('close')
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/50 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="month-picker-title"
        @mousedown.self="emit('close')"
      >
        <section class="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
          <header class="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <div>
              <h2 id="month-picker-title" class="text-base font-bold text-gray-900">選擇月份</h2>
              <p class="mt-0.5 text-xs text-gray-500">選擇要查看場地使用率的月份</p>
            </div>
            <button
              type="button"
              class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              aria-label="關閉"
              @click="emit('close')"
            >
              <LucideX class="h-5 w-5" />
            </button>
          </header>

          <div class="p-5">
            <div class="mb-5 flex items-center justify-between">
              <button
                type="button"
                class="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="前一年"
                :disabled="visibleYear <= 2000"
                @click="shiftYear(-1)"
              >
                <LucideChevronLeft class="h-5 w-5" />
              </button>
              <p class="text-lg font-bold text-gray-900">{{ visibleYear }} 年</p>
              <button
                type="button"
                class="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="後一年"
                :disabled="visibleYear >= 2100"
                @click="shiftYear(1)"
              >
                <LucideChevronRight class="h-5 w-5" />
              </button>
            </div>

            <div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
              <button
                v-for="month in months"
                :key="month"
                type="button"
                class="rounded-xl border px-3 py-3 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-teal-300"
                :class="selectedMonth === month
                  ? 'border-teal-700 bg-teal-700 text-white shadow-sm'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800'"
                :aria-pressed="selectedMonth === month"
                @click="selectedMonth = month"
              >
                {{ month }} 月
              </button>
            </div>
          </div>

          <footer class="flex flex-col-reverse gap-3 border-t border-gray-100 bg-gray-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              class="rounded-lg px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
              @click="selectCurrentMonth"
            >
              回到本月
            </button>
            <div class="flex justify-end gap-2">
              <button
                type="button"
                class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                @click="emit('close')"
              >
                取消
              </button>
              <button
                type="button"
                class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                @click="applyMonth"
              >
                套用月份
              </button>
            </div>
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>
