<script setup lang="ts">
import { BadgeCheck, RotateCcw, Send, Undo2 } from 'lucide-vue-next'
import type { ClosureStatus, ClosureTransitionTarget } from '~/utils/caseClosure'
import { apiErrorMessage } from '~/utils/apiError'

const props = defineProps<{ refresh: () => Promise<void> }>()
const selectedActivity = defineModel<ClosureTransitionTarget | null>({ required: true })
const notificationStore = useNotificationStore()
const titleId = useId()
const noteId = useId()
const selectedTransition = ref<ClosureStatus | null>(null)
const transitionNote = ref('')
const switchingStatus = ref(false)
const transitionError = ref('')
const incompleteItems = ref<string[]>([])
const errorRegion = ref<HTMLElement | null>(null)

const reopenDeadlineFormatter = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function formatReopenDeadline(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.replaceAll('-', '/')
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : reopenDeadlineFormatter.format(date)
}

const selectedActions = computed(() => (selectedActivity.value?.allowedClosureTransitions ?? []).map((value) => {
  if (value === 'review-handler') {
    return {
      value,
      label: '退回承辦人',
      description: '將案件退回承辦人員繼續處理。',
      icon: Undo2,
    }
  }

  if (value === 'completed') {
    return {
      value,
      label: '結案',
      description: '確認本案流程完成並正式結案。',
      icon: BadgeCheck,
    }
  }

  if (selectedActivity.value?.closureStatus === 'completed') {
    return {
      value,
      label: '解除結案',
      description: '解除結案後，案件將回到管理人處理。',
      reopenDeadline: selectedActivity.value.reopenUntilAt ?? selectedActivity.value.reopenUntil,
      icon: RotateCcw,
    }
  }

  return {
    value,
    label: '送呈管理人',
    description: '將案件送交管理人審核。',
    icon: Send,
  }
}))
const selectedAction = computed(() => selectedActions.value.find(action => action.value === selectedTransition.value))

watch(selectedActivity, () => {
  const actions = selectedActions.value
  selectedTransition.value = actions.length === 1 ? actions[0]!.value : null
  transitionNote.value = ''
  transitionError.value = ''
  incompleteItems.value = []
}, { immediate: true })

function closeStatusModal() {
  if (!switchingStatus.value) selectedActivity.value = null
}

async function submitStatusTransition() {
  const activity = selectedActivity.value
  const action = selectedAction.value
  if (!activity || !action || switchingStatus.value) return

  switchingStatus.value = true
  transitionError.value = ''
  incompleteItems.value = []

  try {
    await $fetch(`/api/admin/operations/case-closure/${activity.id}/status`, {
      method: 'POST',
      body: {
        status: action.value,
        note: transitionNote.value.trim() || undefined,
      },
    })
    await props.refresh()
    notificationStore.add('success', '狀態已更新', `案件已${action.label}。`, 3000)
    selectedActivity.value = null
  } catch (error) {
    transitionError.value = apiErrorMessage(error) ?? '狀態更新失敗，請稍後再試。'
    const data = (error as { data?: { data?: { incompleteItems?: unknown } } })?.data?.data
    if (Array.isArray(data?.incompleteItems)) {
      incompleteItems.value = data.incompleteItems.filter((item): item is string => typeof item === 'string')
    }
    await nextTick()
    errorRegion.value?.scrollIntoView({ block: 'nearest' })
  } finally {
    switchingStatus.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="selectedActivity"
      class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/50 p-4"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="titleId"
      @click.self="closeStatusModal"
    >
      <div class="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div class="flex shrink-0 items-start justify-between border-b border-gray-100 px-6 py-5">
          <div>
            <h2 :id="titleId" class="text-xl font-semibold text-gray-900">更新結案狀態</h2>
            <p class="mt-1 text-sm text-gray-500">
              {{ selectedActivity.activityName || '未命名活動' }}
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            :disabled="switchingStatus"
            aria-label="關閉"
            @click="closeStatusModal"
          >
            <LucideX class="h-5 w-5" />
          </button>
        </div>

        <div class="min-h-0 space-y-3 overflow-y-auto px-6 py-5">
          <p class="text-sm font-medium text-gray-700">請選擇本次要執行的動作：</p>
          <button
            v-for="action in selectedActions"
            :key="action.value"
            type="button"
            class="flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors"
            :class="selectedTransition === action.value
              ? 'border-teal-600 bg-teal-50 ring-1 ring-teal-600'
              : 'border-gray-200 hover:border-teal-200 hover:bg-gray-50'"
            :disabled="switchingStatus"
            @click="selectedTransition = action.value"
          >
            <span
              class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
              :class="selectedTransition === action.value ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-500'"
            >
              <component :is="action.icon" class="h-4 w-4" />
            </span>
            <span>
              <span class="block text-sm font-semibold text-gray-900">{{ action.label }}</span>
              <span class="mt-1 block text-sm text-gray-500">{{ action.description }}</span>
              <span v-if="action.reopenDeadline" class="mt-1 block text-sm font-medium text-teal-800">
                超過 <time :datetime="action.reopenDeadline">{{ formatReopenDeadline(action.reopenDeadline) }}</time> 將無法操作解除案件
              </span>
            </span>
          </button>

          <div class="pt-2">
            <label :for="noteId" class="text-sm font-medium text-gray-700">
              處理說明 <span class="font-normal text-gray-400">（選填）</span>
            </label>
            <textarea
              :id="noteId"
              v-model="transitionNote"
              rows="3"
              maxlength="1000"
              class="mt-2 block w-full resize-y rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-gray-50"
              placeholder="例如：補件項目、退回原因或結案說明"
              :disabled="switchingStatus"
            />
            <p class="mt-1 text-right text-xs text-gray-400">{{ transitionNote.length }} / 1000</p>
          </div>

          <div
            v-if="transitionError"
            ref="errorRegion"
            role="alert"
            class="space-y-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            <p>{{ transitionError }}</p>
            <ul v-if="incompleteItems.length" class="list-disc space-y-1 pl-5">
              <li v-for="(item, index) in incompleteItems" :key="index">{{ item }}</li>
            </ul>
          </div>
        </div>

        <div class="flex shrink-0 justify-end gap-3 border-t border-gray-100 bg-gray-50 px-6 py-4">
          <button
            type="button"
            class="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-200 disabled:opacity-50"
            :disabled="switchingStatus"
            @click="closeStatusModal"
          >
            取消
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="!selectedAction || switchingStatus"
            @click="submitStatusTransition"
          >
            <LucideLoader2 v-if="switchingStatus" class="h-4 w-4 animate-spin" />
            <LucideSend v-else class="h-4 w-4" />
            {{ selectedAction?.label || '確認送呈' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
