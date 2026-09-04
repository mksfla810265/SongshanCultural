<script setup lang="ts">
import dayjs from 'dayjs'
import type { CoordinationMeetingFile, CoordinationMeetingRecord } from '~~/shared/types/coordination-meeting'

const props = withDefaults(defineProps<{
  meetings?: CoordinationMeetingRecord[]
  title?: string
  attachmentsPurged?: boolean
  attachmentsPurgeMessage?: string | null
}>(), {
  meetings: () => [],
  title: '技術會議紀錄',
})

function formatDateTime(value?: string | null) {
  if (!value) return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY/MM/DD HH:mm') : '-'
}

function fileId(file: CoordinationMeetingFile) {
  return file.fileId || file.id
}

function viewUrl(file: CoordinationMeetingFile) {
  return `/api/files/${encodeURIComponent(fileId(file))}/view`
}

</script>

<template>
  <section class="rounded-lg border border-gray-200 bg-white p-4">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <LucideFileCheck2 class="h-4 w-4 text-teal-700" />
        <h3 class="text-sm font-semibold text-gray-900">{{ props.title }}</h3>
      </div>
      <span class="text-xs text-gray-400">共 {{ props.meetings.length }} 筆</span>
    </div>

    <div v-if="props.meetings.length" class="space-y-2">
      <div
        v-for="(meeting, index) in props.meetings"
        :key="meeting.id"
        class="flex flex-col gap-3 rounded-md bg-gray-50 px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="min-w-0">
          <p class="text-sm font-medium text-gray-800">
            第 {{ props.meetings.length - index }} 次技術會議
          </p>
          <p class="mt-0.5 text-xs text-gray-500">{{ formatDateTime(meeting.meetingAt) }}</p>
          <p v-if="props.attachmentsPurged || meeting.operationsFile?.missing" class="mt-1 text-xs font-medium text-amber-700">
            {{ props.attachmentsPurgeMessage || '已超過結案兩個月後，資料已被刪除' }}
          </p>
          <p v-else-if="!meeting.operationsFile" class="mt-1 text-xs text-amber-700">
            尚未上傳簽署完成的會議紀錄
          </p>
        </div>

        <div v-if="meeting.operationsFile && !meeting.operationsFile.missing && !props.attachmentsPurged" class="flex shrink-0">
          <a
            :href="viewUrl(meeting.operationsFile)"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center justify-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:border-teal-300 hover:text-teal-700"
          >
            <LucideEye class="h-3.5 w-3.5" />
            檢視
          </a>
        </div>
      </div>
    </div>

    <p v-else class="text-sm text-gray-500">尚無技術會議紀錄</p>
  </section>
</template>
