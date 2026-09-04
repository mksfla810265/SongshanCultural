<script setup lang="ts">
import dayjs from 'dayjs'

definePageMeta({ layout: 'applicant' })

interface FilePayload {
  id: string
  missing?: boolean
}

interface MeetingRecord {
  id: string
  meetingAt?: string | null
  operationsFile?: FilePayload | null
}

interface CoordinationMeetingResponse {
  meetings: MeetingRecord[]
}

const route = useRoute()
const applicationId = computed(() => route.params.id as string)
const {
  data: coordination,
  status,
} = await useFetch<CoordinationMeetingResponse>(
  computed(() => `/api/applications/${applicationId.value}/coordination-meeting`),
  { default: () => ({ meetings: [] }) },
)

const meetings = computed(() => coordination.value?.meetings ?? [])

function formatDateTime(value?: string | null) {
  return value ? dayjs(value).format('YYYY/MM/DD HH:mm') : '尚未公告'
}

function downloadUrl(fileId: string) {
  return `/api/files/${encodeURIComponent(fileId)}/download`
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-gray-900">技術會議紀錄</h1>
      <p class="mt-1 text-sm text-gray-500">查看每次技術會議時間，並下載已完成簽署的會議紀錄文件</p>
    </div>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div
      v-if="status !== 'pending' && !meetings.length"
      class="border-y border-gray-200 py-12 text-center text-sm text-gray-500"
    >
      尚無技術會議紀錄
    </div>

    <div v-else-if="status !== 'pending'" class="space-y-4">
      <article
        v-for="(meeting, index) in meetings"
        :key="meeting.id"
        class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm"
      >
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex items-start gap-3">
            <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-teal-50 text-teal-700">
              <LucideCalendarClock class="h-5 w-5" />
            </div>
            <div>
              <h2 class="font-semibold text-gray-900">第 {{ meetings.length - index }} 次技術會議</h2>
              <p class="mt-1 text-sm text-gray-500">
                會議時間：{{ formatDateTime(meeting.meetingAt) }}
              </p>
            </div>
          </div>

          <a
            v-if="meeting.operationsFile && !meeting.operationsFile.missing"
            :href="downloadUrl(meeting.operationsFile.id)"
            class="inline-flex items-center justify-center gap-2 rounded-md border border-teal-200 px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
          >
            <LucideDownload class="h-4 w-4" />
            下載文件
          </a>
          <div
            v-else-if="meeting.operationsFile?.missing"
            class="inline-flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm font-medium text-amber-700"
          >
            <LucideFileX2 class="h-4 w-4" />
            附件已於結案後清除
          </div>
          <div
            v-else
            class="inline-flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm font-medium text-amber-700"
          >
            <LucideFileText class="h-4 w-4" />
            尚未完成簽署，尚無文件
          </div>
        </div>
      </article>
    </div>
  </div>
</template>
