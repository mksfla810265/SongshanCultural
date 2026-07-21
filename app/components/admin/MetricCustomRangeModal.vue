<script setup lang="ts">
import FormDateInput from '~/components/form/FormDateInput.vue'

const props = defineProps<{
  open: boolean
  initialStart: string
  initialEnd: string
}>()

const emit = defineEmits<{
  'close': []
  'apply': [range: { startDate: string, endDate: string }]
}>()

const startDate = ref('')
const endDate = ref('')
const errorMessage = ref('')

watch(
  () => props.open,
  (open) => {
    if (!open) return
    startDate.value = props.initialStart
    endDate.value = props.initialEnd
    errorMessage.value = ''
  },
)

function applyRange() {
  errorMessage.value = ''

  if (!startDate.value || !endDate.value) {
    errorMessage.value = '請選擇開始與結束日期。'
    return
  }

  if (startDate.value > endDate.value) {
    errorMessage.value = '結束日期不可早於開始日期。'
    return
  }

  emit('apply', {
    startDate: startDate.value,
    endDate: endDate.value,
  })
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
        aria-labelledby="metric-custom-range-title"
        @click.self="emit('close')"
      >
        <form class="w-full max-w-lg rounded-xl bg-white shadow-2xl" @submit.prevent="applyRange">
          <div class="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <div>
              <h2 id="metric-custom-range-title" class="text-lg font-semibold text-gray-900">自訂查詢期間</h2>
              <p class="mt-1 text-xs text-gray-500">選擇柱狀圖要顯示的開始與結束日期</p>
            </div>
            <button
              type="button"
              class="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
              aria-label="關閉"
              @click="emit('close')"
            >
              <LucideX class="h-5 w-5" />
            </button>
          </div>

          <div class="grid gap-4 px-5 py-5 sm:grid-cols-2">
            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">開始日期</label>
              <FormDateInput v-model="startDate" :max="endDate || undefined" class="w-full" />
            </div>
            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">結束日期</label>
              <FormDateInput v-model="endDate" :min="startDate || undefined" class="w-full" />
            </div>
            <p v-if="errorMessage" class="text-sm text-rose-700 sm:col-span-2">{{ errorMessage }}</p>
          </div>

          <div class="flex justify-end gap-2 border-t border-gray-100 px-5 py-4">
            <button
              type="button"
              class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
              @click="emit('close')"
            >
              取消
            </button>
            <button
              type="submit"
              class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800"
            >
              套用日期
            </button>
          </div>
        </form>
      </div>
    </Transition>
  </Teleport>
</template>
