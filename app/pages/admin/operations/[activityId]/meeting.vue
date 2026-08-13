<script setup lang="ts">
import dayjs from 'dayjs'
import { inlineApiErrorMessage } from '~/utils/apiError'

definePageMeta({ layout: 'admin' })

interface FilePayload {
  id: string
  name: string
  size: number
  mimeType?: string | null
}

interface MeetingRecord {
  id: string
  meetingAt?: string | null
  submissionDueAt?: string | null
  operationsFile: FilePayload
  applicantSignedFile?: FilePayload | null
  createdBy?: { id: string; name: string } | null
  createdAt: string
  applicantSubmittedAt?: string | null
  status: 'awaiting_signature' | 'completed'
}

interface MeetingResponse {
  canCreate: boolean
  meetings: MeetingRecord[]
}

interface ActivityDetail {
  id: string
  activityName?: string | null
  organizationName?: string | null
  coordinationMeeting?: { meetingAt?: string | null } | null
}

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)

const { data: activity } = await useFetch<ActivityDetail>(
  computed(() => `/api/admin/venue-ops/activities/${activityId.value}`),
)
const {
  data: meetingData,
  status,
  refresh,
} = await useFetch<MeetingResponse>(
  computed(() => `/api/admin/operations/activities/${activityId.value}/coordination-meetings`),
  { default: () => ({ canCreate: true, meetings: [] }) },
)

const modalOpen = ref(false)
const operationsFile = ref<File | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const saving = ref(false)
const submitError = ref('')
const configuredMeetingAt = computed(() => activity.value?.coordinationMeeting?.meetingAt ?? null)
const latestMeeting = computed(() => meetingData.value?.meetings?.[0] ?? null)
const isPreviousMeetingTime = computed(() => Boolean(
  configuredMeetingAt.value
  && latestMeeting.value?.meetingAt
  && dayjs(configuredMeetingAt.value).isSame(dayjs(latestMeeting.value.meetingAt)),
))

function formatDateTime(value?: string | null) {
  return value ? dayjs(value).format('YYYY/MM/DD HH:mm') : '-'
}

function formatSize(bytes?: number) {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function openModal() {
  if (!meetingData.value?.canCreate || !configuredMeetingAt.value || isPreviousMeetingTime.value) return
  operationsFile.value = null
  if (fileInput.value) fileInput.value.value = ''
  submitError.value = ''
  modalOpen.value = true
}

function closeModal() {
  if (saving.value) return
  modalOpen.value = false
}

function selectOperationsFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  submitError.value = ''

  if (file && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    operationsFile.value = null
    input.value = ''
    submitError.value = '會議紀錄必須是 PDF 檔案'
    return
  }

  if (file && file.size > 25 * 1024 * 1024) {
    operationsFile.value = null
    input.value = ''
    submitError.value = '檔案大小不可超過 25MB'
    return
  }

  operationsFile.value = file
}

async function createMeeting() {
  if (!operationsFile.value) return

  saving.value = true
  submitError.value = ''
  try {
    const formData = new FormData()
    formData.append('file', operationsFile.value)
    const uploaded = await $fetch<{ id?: string; fileId?: string }>('/api/upload', {
      method: 'POST',
      body: formData,
    })
    const fileId = uploaded.id ?? uploaded.fileId
    if (!fileId) throw new Error('檔案上傳失敗')

    await $fetch(`/api/admin/operations/activities/${activityId.value}/coordination-meetings`, {
      method: 'POST',
      body: {
        fileId,
      },
    })
    await refresh()
    modalOpen.value = false
    useNotificationStore().add('success', '新增成功', '會議紀錄已提供給活動單位簽署')
  }
  catch (error: any) {
    submitError.value = inlineApiErrorMessage(error, '新增會議紀錄失敗')
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <NuxtLink
          :to="`/admin/operations/${activityId}`"
          class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <LucideArrowLeft class="h-4 w-4" />
          返回活動詳情
        </NuxtLink>
        <h1 class="text-2xl font-bold text-gray-900">技術會議紀錄</h1>
        <p class="mt-1 text-sm text-gray-500">
          {{ activity?.activityName || '-' }} · {{ activity?.organizationName || '-' }}
        </p>
      </div>

      <button
        type="button"
        :disabled="!meetingData?.canCreate || !configuredMeetingAt || isPreviousMeetingTime"
        class="inline-flex items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
        :title="!configuredMeetingAt
          ? '請先於活動詳情設定技術會議時間'
          : isPreviousMeetingTime
            ? '請先設定不同於前次會議的時間'
          : meetingData?.canCreate
            ? '新增會議'
            : '活動單位尚未完成最新一筆簽署檔案'"
        @click="openModal"
      >
        <LucidePlus class="h-4 w-4" />
        新增會議
      </button>
    </div>

    <div
      v-if="meetingData && !meetingData.canCreate"
      class="flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
    >
      <LucideClock3 class="mt-0.5 h-4 w-4 shrink-0" />
      活動單位尚未送回最新一筆簽署檔案，完成前無法新增下一次會議。
    </div>

    <div
      v-else-if="!configuredMeetingAt"
      class="flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
    >
      <LucideCalendarClock class="mt-0.5 h-4 w-4 shrink-0" />
      請先返回活動詳情設定技術會議時間，設定完成後才可新增會議及上傳檔案。
    </div>

    <div
      v-else-if="isPreviousMeetingTime"
      class="flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
    >
      <LucideCalendarClock class="mt-0.5 h-4 w-4 shrink-0" />
      目前設定的會議時間與前次相同，請先返回活動詳情設定新的會議時間。
    </div>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div
      v-else-if="!meetingData?.meetings.length"
      class="border-y border-gray-200 py-12 text-center text-sm text-gray-500"
    >
      尚無技術會議紀錄
    </div>

    <div v-else class="space-y-4">
      <article
        v-for="(meeting, index) in meetingData.meetings"
        :key="meeting.id"
        class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm"
      >
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="font-semibold text-gray-900">第 {{ meetingData.meetings.length - index }} 次會議</h2>
              <span
                class="rounded-md px-2 py-1 text-xs font-medium"
                :class="meeting.status === 'completed'
                  ? 'bg-green-50 text-green-700'
                  : 'bg-amber-50 text-amber-700'"
              >
                {{ meeting.status === 'completed' ? '已完成簽署' : '待活動單位簽署' }}
              </span>
            </div>
            <p class="mt-1 text-sm text-gray-500">
              會議時間：{{ formatDateTime(meeting.meetingAt) }}
            </p>
            <p v-if="meeting.submissionDueAt" class="mt-1 text-sm text-gray-500">
              繳件時間：{{ formatDateTime(meeting.submissionDueAt) }}
            </p>
            <p class="mt-1 text-xs text-gray-400">
              建立於 {{ formatDateTime(meeting.createdAt) }}<span v-if="meeting.createdBy?.name">，建立人 {{ meeting.createdBy.name }}</span>
            </p>
          </div>
        </div>

        <div class="mt-4 grid gap-4 md:grid-cols-2">
          <div class="border-t border-gray-100 pt-3">
            <p class="mb-2 text-xs font-medium text-gray-500">維運上傳會議紀錄</p>
            <div class="flex items-center justify-between gap-3">
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-gray-800">{{ meeting.operationsFile.name }}</p>
                <p class="text-xs text-gray-400">{{ formatSize(meeting.operationsFile.size) }}</p>
              </div>
              <a
                :href="`/api/files/${meeting.operationsFile.id}/download`"
                class="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-teal-700 hover:text-teal-800"
              >
                <LucideDownload class="h-4 w-4" />下載
              </a>
            </div>
          </div>

          <div class="border-t border-gray-100 pt-3">
            <p class="mb-2 text-xs font-medium text-gray-500">活動單位簽署檔案</p>
            <div v-if="meeting.applicantSignedFile" class="flex items-center justify-between gap-3">
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-gray-800">{{ meeting.applicantSignedFile.name }}</p>
                <p class="text-xs text-gray-400">送出於 {{ formatDateTime(meeting.applicantSubmittedAt) }}</p>
              </div>
              <a
                :href="`/api/files/${meeting.applicantSignedFile.id}/download`"
                class="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-teal-700 hover:text-teal-800"
              >
                <LucideDownload class="h-4 w-4" />下載
              </a>
            </div>
            <p v-else class="text-sm text-amber-700">尚未上傳</p>
          </div>
        </div>
      </article>
    </div>

    <Teleport to="body">
      <div v-if="modalOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div class="w-full max-w-lg rounded-lg bg-white shadow-xl">
          <div class="flex items-start justify-between border-b border-gray-100 px-5 py-4">
            <div>
              <h2 class="text-lg font-semibold text-gray-900">新增會議</h2>
              <p class="mt-1 text-sm text-gray-500">上傳後將立即提供給活動單位下載簽署</p>
            </div>
            <button type="button" class="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600" title="關閉" @click="closeModal">
              <LucideX class="h-5 w-5" />
            </button>
          </div>

          <div class="space-y-5 px-5 py-5">
            <div>
              <p class="mb-1 text-sm font-medium text-gray-700">會議時間</p>
              <div class="flex items-center gap-2 rounded-md border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-700">
                <LucideCalendarClock class="h-4 w-4 shrink-0 text-teal-700" />
                <span v-if="configuredMeetingAt" class="font-medium">{{ formatDateTime(configuredMeetingAt) }}</span>
                <span v-else class="text-gray-500">尚未設定</span>
              </div>
            </div>

            <div>
              <label for="operations-meeting-file" class="mb-2 block text-sm font-medium text-gray-700">會議紀錄 PDF</label>
              <input
                id="operations-meeting-file"
                ref="fileInput"
                type="file"
                accept="application/pdf,.pdf"
                class="block w-full rounded-md border border-gray-300 bg-white text-sm text-gray-700 file:mr-4 file:border-0 file:border-r file:border-gray-200 file:bg-gray-50 file:px-4 file:py-2.5 file:text-sm file:font-medium file:text-teal-700 hover:file:bg-teal-50"
                @change="selectOperationsFile"
              />
              <p class="mt-1.5 text-xs text-gray-500">僅限 PDF，檔案上限 25MB</p>
            </div>

            <p v-if="submitError" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {{ submitError }}
            </p>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-100 px-5 py-4">
            <button type="button" :disabled="saving" class="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50" @click="closeModal">
              取消
            </button>
            <button
              type="button"
              :disabled="!operationsFile || saving"
              class="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              @click="createMeeting"
            >
              <LucideLoader2 v-if="saving" class="h-4 w-4 animate-spin" />
              建立並送出
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
