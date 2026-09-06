<script setup lang="ts">
import { FORM_ACCESS_PAGES } from '~~/shared/constants/form-access'
import type { ApplicationWorkflowHistory } from '~~/shared/types/application-workflow'

const props = defineProps<{
  history?: ApplicationWorkflowHistory | null
  showActor?: boolean
}>()

const blockLabels = new Map(
  FORM_ACCESS_PAGES.flatMap(page => page.blocks.map(block => [block.key, `${page.label}／${block.label}`] as const)),
)

const events = computed(() => props.history?.events ?? [])

function formatDateTime(value?: string | null) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function eventClass(type: string) {
  if (type === 'approved') return 'border-emerald-200 bg-emerald-50 text-emerald-700'
  if (type === 'revision_reopened') return 'border-orange-200 bg-orange-50 text-orange-700'
  if (type === 'approval_revoked') return 'border-amber-200 bg-amber-50 text-amber-700'
  if (type === 'submitted') return 'border-blue-200 bg-blue-50 text-blue-700'
  return 'border-teal-200 bg-teal-50 text-teal-700'
}
</script>

<template>
  <div v-if="events.length" class="relative">
    <div class="absolute bottom-6 left-5 top-6 w-px bg-gray-200" />

    <ol class="space-y-5">
      <li v-for="event in events" :key="event.id" class="relative flex gap-4">
        <span
          class="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border bg-white"
          :class="eventClass(event.type)"
        >
          <LucideBadgeCheck v-if="event.type === 'approved'" class="h-5 w-5" />
          <LucideRotateCcw v-else-if="event.type === 'revision_reopened'" class="h-5 w-5" />
          <LucideUndo2 v-else-if="event.type === 'approval_revoked'" class="h-5 w-5" />
          <LucideSend v-else-if="event.type === 'submitted'" class="h-5 w-5" />
          <LucideDoorOpen v-else class="h-5 w-5" />
        </span>

        <div class="min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm">
          <div class="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h3 class="font-semibold text-gray-900">{{ event.title }}</h3>
            <time class="shrink-0 text-xs text-gray-500">{{ formatDateTime(event.occurredAt) }}</time>
          </div>
          <p class="mt-1 text-sm text-gray-600">{{ event.description }}</p>
          <p v-if="props.showActor !== false && event.actor?.name" class="mt-2 text-xs text-gray-400">操作人員：{{ event.actor.name }}</p>

          <div v-if="event.blocks.length" class="mt-3 flex flex-wrap gap-1.5">
            <span
              v-for="block in event.blocks"
              :key="block"
              class="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-700 ring-1 ring-orange-100"
            >
              {{ blockLabels.get(block) || block }}
            </span>
          </div>
        </div>
      </li>
    </ol>
  </div>

  <div v-else class="rounded-lg border-2 border-dashed border-gray-200 px-4 py-10 text-center text-sm text-gray-500">
    尚無歷程紀錄
  </div>
</template>
