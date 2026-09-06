<script setup lang="ts">
import type { ApplicationWorkflowHistory } from '~~/shared/types/application-workflow'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = computed(() => route.params.id as string)

const { data: history, status, error } = useFetch<ApplicationWorkflowHistory>(
  computed(() => `/api/applications/${applicationId.value}/history`),
)

const statusClass = computed(() => {
  if (history.value?.currentStatus === 'approved') return 'bg-emerald-50 text-emerald-700 ring-emerald-100'
  if (history.value?.currentStatus === 'draft') return 'bg-orange-50 text-orange-700 ring-orange-100'
  if (history.value?.currentStatus === 'reviewing') return 'bg-amber-50 text-amber-700 ring-amber-100'
  return 'bg-gray-50 text-gray-700 ring-gray-100'
})
</script>

<template>
  <div class="space-y-6">
    <div>
      <p class="text-sm font-medium text-teal-700">申請案 #{{ applicationId }}</p>
      <h1 class="mt-1 text-2xl font-bold text-gray-900">歷史紀錄</h1>
      <p class="mt-1 text-sm text-gray-500">查看表單開放、送出、重填與核准紀錄。</p>
    </div>

    <div v-if="status === 'pending'" class="flex justify-center py-16">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="error" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      歷程載入失敗，請稍後再試。
    </div>

    <template v-else-if="history">
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <p class="text-xs font-medium text-gray-500">目前狀態</p>
          <span class="mt-2 inline-flex rounded-full px-3 py-1 text-sm font-semibold ring-1" :class="statusClass">
            {{ history.currentStatusLabel }}
          </span>
        </div>
        <div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <p class="text-xs font-medium text-gray-500">填寫階段</p>
          <p class="mt-2 text-lg font-semibold text-gray-900">{{ history.currentRevisionLabel }}</p>
        </div>
      </div>

      <ApplicationHistoryTimeline :history="history" :show-actor="false" />
    </template>
  </div>
</template>
