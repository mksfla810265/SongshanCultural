<script setup lang="ts">
import dayjs from 'dayjs'

definePageMeta({ layout: 'applicant' })

interface FilePayload {
  id: string
  name: string
  size: number
}

interface MeetingRecord {
  id: string
  meetingAt?: string | null
  submissionDueAt?: string | null
  operationsFile: FilePayload
  applicantSignedFile?: FilePayload | null
  createdAt: string
  applicantSubmittedAt?: string | null
  status: 'awaiting_signature' | 'completed'
}

interface CoordinationMeetingResponse {
  sequence?: number | null
  meetingAt?: string | null
  submissionDueAt?: string | null
  setAt?: string | null
  setBy?: {
    id: string
    name: string
    account: string
  } | null
  meetings: MeetingRecord[]
}

const route = useRoute()
const applicationId = computed(() => route.params.id as string)
const {
  data: coordination,
  status,
  refresh,
} = await useFetch<CoordinationMeetingResponse>(
  computed(() => `/api/applications/${applicationId.value}/coordination-meeting`),
  { default: () => ({ meetings: [] }) },
)

const signedFile = ref<File | null>(null)
const signedFileInput = ref<HTMLInputElement | null>(null)
const submitting = ref(false)
const submitError = ref('')

const latestMeeting = computed(() => coordination.value?.meetings?.[0] ?? null)
const latestNeedsSignature = computed(() => latestMeeting.value?.status === 'awaiting_signature')

watch(() => latestMeeting.value?.id, () => {
  signedFile.value = null
  if (signedFileInput.value) signedFileInput.value.value = ''
  submitError.value = ''
})

function formatDateTime(value?: string | null) {
  return value ? dayjs(value).format('YYYY/MM/DD HH:mm') : '-'
}

function formatSize(bytes?: number) {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function selectSignedFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  submitError.value = ''

  if (file && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    signedFile.value = null
    input.value = ''
    submitError.value = '簽署檔案必須是 PDF 檔案'
    return
  }

  if (file && file.size > 25 * 1024 * 1024) {
    signedFile.value = null
    input.value = ''
    submitError.value = '檔案大小不可超過 25MB'
    return
  }

  signedFile.value = file
}

async function submitSignedFile() {
  const meeting = latestMeeting.value
  if (!meeting || !signedFile.value || !latestNeedsSignature.value) return

  submitting.value = true
  submitError.value = ''
  try {
    const formData = new FormData()
    formData.append('file', signedFile.value)
    const uploaded = await $fetch<{ id?: string; fileId?: string }>('/api/upload', {
      method: 'POST',
      body: formData,
    })
    const fileId = uploaded.id ?? uploaded.fileId
    if (!fileId) throw new Error('檔案上傳失敗')

    await $fetch(`/api/applications/${applicationId.value}/coordination-meetings/${meeting.id}/submit`, {
      method: 'POST',
      body: { fileId },
    })
    await refresh()
    await refreshNuxtData(`application-stepper-progress-${applicationId.value}`)
    signedFile.value = null
    if (signedFileInput.value) signedFileInput.value.value = ''
    useNotificationStore().add('success', '送出成功', '簽署檔案已送出，送出後無法變更')
  }
  catch (error: any) {
    submitError.value = error?.data?.message || error?.message || '簽署檔案送出失敗'
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-gray-900">技術會議紀錄</h1>
      <p class="mt-1 text-sm text-gray-500">下載維運提供的會議紀錄，簽署並掃描為 PDF 後上傳送出</p>
    </div>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <section v-else class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div class="flex items-start gap-4">
        <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-teal-50 text-teal-700">
          <LucideCalendarClock class="h-6 w-6" />
        </div>
        <div class="min-w-0 flex-1">
          <p v-if="coordination?.sequence" class="mb-3 text-sm font-semibold text-teal-700">
            第 {{ coordination.sequence }} 次技術會議
          </p>
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <p class="text-sm text-gray-500">技術會議時間</p>
              <p v-if="coordination?.meetingAt" class="mt-1 text-xl font-semibold text-gray-900">
                {{ formatDateTime(coordination.meetingAt) }}
              </p>
              <p v-else class="mt-1 text-base font-medium text-gray-700">尚未公告</p>
            </div>

            <div class="border-t border-gray-200 pt-4 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
              <p class="text-sm font-medium text-red-600">繳件時間</p>
              <p v-if="coordination?.submissionDueAt" class="mt-1 text-xl font-semibold text-red-700">
                {{ formatDateTime(coordination.submissionDueAt) }}
              </p>
              <p v-else class="mt-1 text-base font-medium text-gray-700">尚未公告</p>
            </div>
          </div>

          <p v-if="coordination?.setBy?.name || coordination?.setAt" class="mt-3 text-sm text-gray-500">
            <span v-if="coordination?.setBy?.name">由 {{ coordination.setBy.name }} 設定</span>
            <span v-if="coordination?.setBy?.name && coordination?.setAt"> · </span>
            <span v-if="coordination?.setAt">{{ formatDateTime(coordination.setAt) }}</span>
          </p>
        </div>
      </div>
    </section>

    <div
      v-if="status !== 'pending' && !coordination?.meetings.length"
      class="border-y border-gray-200 py-12 text-center text-sm text-gray-500"
    >
      尚無需要處理的技術會議紀錄
    </div>

    <div v-else-if="status !== 'pending'" class="space-y-4">
      <article
        v-for="(meeting, index) in coordination.meetings"
        :key="meeting.id"
        class="rounded-lg border bg-white p-5 shadow-sm"
        :class="index === 0 && meeting.status === 'awaiting_signature' ? 'border-amber-300' : 'border-gray-200'"
      >
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="font-semibold text-gray-900">第 {{ coordination.meetings.length - index }} 次會議</h2>
              <span
                class="rounded-md px-2 py-1 text-xs font-medium"
                :class="meeting.status === 'completed'
                  ? 'bg-green-50 text-green-700'
                  : 'bg-amber-50 text-amber-700'"
              >
                {{ meeting.status === 'completed' ? '已完成' : '待簽署送出' }}
              </span>
            </div>
            <p class="mt-1 text-sm text-gray-500">會議時間：{{ formatDateTime(meeting.meetingAt) }}</p>
            <p v-if="meeting.submissionDueAt" class="mt-1 text-sm font-medium text-red-600">
              繳件時間：{{ formatDateTime(meeting.submissionDueAt) }}
            </p>
          </div>
          <a
            :href="`/api/files/${meeting.operationsFile.id}/download`"
            class="inline-flex items-center justify-center gap-2 rounded-md border border-teal-200 px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
          >
            <LucideDownload class="h-4 w-4" />
            下載會議紀錄
          </a>
        </div>

        <div class="mt-4 border-t border-gray-100 pt-4">
          <div class="flex items-center gap-3">
            <LucideFileText class="h-5 w-5 shrink-0 text-gray-400" />
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-gray-800">{{ meeting.operationsFile.name }}</p>
              <p class="text-xs text-gray-400">{{ formatSize(meeting.operationsFile.size) }}</p>
            </div>
          </div>
        </div>

        <div v-if="meeting.applicantSignedFile" class="mt-4 border-t border-gray-100 pt-4">
          <p class="mb-2 text-sm font-medium text-gray-700">已送出的簽署檔案</p>
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="truncate text-sm text-gray-800">{{ meeting.applicantSignedFile.name }}</p>
              <p class="text-xs text-gray-400">送出於 {{ formatDateTime(meeting.applicantSubmittedAt) }}</p>
            </div>
            <a
              :href="`/api/files/${meeting.applicantSignedFile.id}/download`"
              class="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-teal-700 hover:text-teal-800"
            >
              <LucideDownload class="h-4 w-4" />下載
            </a>
          </div>
          <p class="mt-3 text-xs text-gray-500">此筆已送出，無法更換檔案。</p>
        </div>

        <div v-else-if="index === 0" class="mt-4 border-t border-gray-100 pt-4">
          <p class="text-sm font-medium text-gray-900">上傳簽署後的 PDF</p>
          <p class="mb-3 mt-1 text-xs text-amber-700">請確認檔案正確再送出，送出後無法修改。</p>
          <label for="applicant-signed-meeting-file" class="mb-2 block text-sm font-medium text-gray-700">
            簽署 PDF 檔案
          </label>
          <input
            id="applicant-signed-meeting-file"
            ref="signedFileInput"
            type="file"
            accept="application/pdf,.pdf"
            class="block w-full rounded-md border border-gray-300 bg-white text-sm text-gray-700 file:mr-4 file:border-0 file:border-r file:border-gray-200 file:bg-gray-50 file:px-4 file:py-2.5 file:text-sm file:font-medium file:text-teal-700 hover:file:bg-teal-50"
            @change="selectSignedFile"
          />
          <p class="mt-1.5 text-xs text-gray-500">僅限 PDF，檔案上限 25MB</p>

          <p v-if="submitError" class="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {{ submitError }}
          </p>

          <div class="mt-4 flex justify-end">
            <button
              type="button"
              :disabled="!signedFile || submitting"
              class="inline-flex items-center gap-2 rounded-md bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              @click="submitSignedFile"
            >
              <LucideLoader2 v-if="submitting" class="h-4 w-4 animate-spin" />
              送出簽署檔案
            </button>
          </div>
        </div>
      </article>
    </div>

  </div>
</template>
