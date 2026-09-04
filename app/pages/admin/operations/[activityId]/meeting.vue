<script setup lang="ts">
import dayjs from 'dayjs'
import FormDateTimeInput from '~/components/form/FormDateTimeInput.vue'
import { inlineApiErrorMessage } from '~/utils/apiError'

definePageMeta({ layout: 'admin' })

interface FilePayload {
  id: string
  name: string
  size: number
  mimeType?: string | null
  missing?: boolean
}

interface MeetingRecord {
  id: string
  meetingAt?: string | null
  operationsFile?: FilePayload | null
  createdBy?: { id: string, name: string } | null
  createdAt?: string | null
  status: 'awaiting_signature' | 'completed'
}

interface MeetingResponse {
  canCreate: boolean
  canSetNextMeeting?: boolean
  meetings: MeetingRecord[]
}

interface ActivityDetail {
  id: string
  activityName?: string | null
  organizationName?: string | null
}

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)
const notificationStore = useNotificationStore()

const { data: activity } = await useFetch<ActivityDetail>(
  computed(() => `/api/admin/venue-ops/activities/${activityId.value}`),
)
const {
  data: meetingData,
  status,
  error: loadError,
  refresh,
} = await useFetch<MeetingResponse>(
  computed(() => `/api/admin/operations/activities/${activityId.value}/coordination-meetings`),
  { default: () => ({ canCreate: true, meetings: [] }) },
)

const modalOpen = ref(false)
const editingMeeting = ref<MeetingRecord | null>(null)
const meetingDateTime = ref('')
const saving = ref(false)
const submitError = ref('')
const uploadingMeetingId = ref<string | null>(null)
const uploadErrors = reactive<Record<string, string>>({})
const meetingAllowedMinutes = [0, 10, 20, 30, 40, 50]

function formatDateTime(value?: string | null) {
  if (!value) return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY/MM/DD HH:mm') : '-'
}

function formatSize(bytes?: number) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function roundUpToTenMinutes(value: dayjs.Dayjs) {
  const remainder = value.minute() % 10
  const needsRounding = remainder !== 0 || value.second() !== 0 || value.millisecond() !== 0
  return (needsRounding ? value.add(remainder ? 10 - remainder : 10, 'minute') : value)
    .second(0)
    .millisecond(0)
}

function isMeetingCompleted(meeting: MeetingRecord) {
  return Boolean(meeting.operationsFile)
}

function previousMeeting(meeting: MeetingRecord | null) {
  const meetings = meetingData.value?.meetings ?? []
  if (!meeting) return meetings[0] ?? null

  const index = meetings.findIndex(item => item.id === meeting.id)
  return index >= 0 ? meetings[index + 1] ?? null : null
}

function minimumMeetingTime(meeting: MeetingRecord | null) {
  const previous = previousMeeting(meeting)
  if (!previous?.meetingAt) return null

  const value = dayjs(previous.meetingAt)
  return value.isValid() ? value : null
}

function validateMeetingDateTime() {
  if (!meetingDateTime.value) return '請設定技術會議時間'

  const selected = dayjs(meetingDateTime.value)
  if (!selected.isValid()) return '技術會議時間格式不正確'

  const minimum = minimumMeetingTime(editingMeeting.value)
  if (minimum && !selected.isAfter(minimum)) {
    return `技術會議時間必須晚於前一次會議時間（${formatDateTime(minimum.toISOString())}）`
  }

  return ''
}

function openCreateModal() {
  if (loadError.value || !meetingData.value?.canCreate) return

  editingMeeting.value = null
  let defaultTime = roundUpToTenMinutes(dayjs())
  const minimum = minimumMeetingTime(null)
  if (minimum && !defaultTime.isAfter(minimum)) {
    defaultTime = minimum.add(10, 'minute')
  }

  meetingDateTime.value = defaultTime.format('YYYY-MM-DDTHH:mm')
  submitError.value = ''
  modalOpen.value = true
}

function openEditModal(meeting: MeetingRecord) {
  if (isMeetingCompleted(meeting) || uploadingMeetingId.value !== null || !meeting.meetingAt) return

  const meetingAt = dayjs(meeting.meetingAt)
  if (!meetingAt.isValid()) return

  editingMeeting.value = meeting
  meetingDateTime.value = meetingAt.format('YYYY-MM-DDTHH:mm')
  submitError.value = ''
  modalOpen.value = true
}

function closeModal(force = false) {
  if (saving.value && !force) return
  modalOpen.value = false
  editingMeeting.value = null
  meetingDateTime.value = ''
  submitError.value = ''
}

async function saveMeetingTime() {
  const validationError = validateMeetingDateTime()
  if (validationError) {
    submitError.value = validationError
    return
  }

  const meeting = editingMeeting.value
  saving.value = true
  submitError.value = ''
  try {
    if (meeting) {
      await $fetch(
        `/api/admin/operations/activities/${activityId.value}/coordination-meetings/${encodeURIComponent(meeting.id)}`,
        {
          method: 'PATCH',
          body: { meetingAt: meetingDateTime.value },
        },
      )
    }
    else {
      await $fetch(`/api/admin/operations/activities/${activityId.value}/coordination-meetings`, {
        method: 'POST',
        body: { meetingAt: meetingDateTime.value },
      })
    }

    await refresh()
    closeModal(true)
    notificationStore.add(
      'success',
      meeting ? '修改成功' : '新增成功',
      meeting ? '技術會議時間已更新' : '技術會議已建立，請於該次會議上傳簽署紀錄',
    )
  }
  catch (error: any) {
    submitError.value = inlineApiErrorMessage(error, meeting ? '修改技術會議時間失敗' : '新增技術會議失敗')
  }
  finally {
    saving.value = false
  }
}

function validateMeetingFile(file: File) {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return '技術會議紀錄必須是 PDF 檔案'
  }
  if (file.size > 25 * 1024 * 1024) {
    return '檔案大小不可超過 25MB'
  }
  return ''
}

async function selectMeetingFile(meeting: MeetingRecord, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  input.value = ''
  uploadErrors[meeting.id] = ''
  if (!file) return

  const validationError = validateMeetingFile(file)
  if (validationError) {
    uploadErrors[meeting.id] = validationError
    return
  }

  await uploadMeetingFile(meeting, file)
}

async function uploadMeetingFile(meeting: MeetingRecord, file: File) {
  const replacing = Boolean(meeting.operationsFile)
  uploadingMeetingId.value = meeting.id
  uploadErrors[meeting.id] = ''

  try {
    const formData = new FormData()
    formData.append('file', file)
    const uploaded = await $fetch<{ id?: string, fileId?: string }>('/api/upload', {
      method: 'POST',
      body: formData,
    })
    const fileId = uploaded.id ?? uploaded.fileId
    if (!fileId) throw new Error('檔案上傳完成，但未取得檔案編號')

    await $fetch(
      `/api/admin/operations/activities/${activityId.value}/coordination-meetings/${encodeURIComponent(meeting.id)}`,
      {
        method: 'PATCH',
        body: { fileId },
      },
    )
    await refresh()
    notificationStore.add(
      'success',
      replacing ? '替換成功' : '上傳成功',
      replacing ? '技術會議紀錄已替換' : '技術會議紀錄已上傳，本次會議已完成簽署',
    )
  }
  catch (error: any) {
    uploadErrors[meeting.id] = inlineApiErrorMessage(error, replacing ? '替換技術會議紀錄失敗' : '上傳技術會議紀錄失敗')
  }
  finally {
    uploadingMeetingId.value = null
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
        :disabled="status === 'pending' || !!loadError || !meetingData?.canCreate"
        class="inline-flex items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
        :title="loadError
          ? '技術會議紀錄載入失敗'
          : meetingData?.canCreate ? '新增會議' : '請先上傳最新一筆技術會議紀錄'"
        @click="openCreateModal"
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
      最新一次會議尚未上傳技術會議紀錄，完成簽署紀錄後才能新增下一次會議。
    </div>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <p v-else-if="loadError" class="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      技術會議紀錄載入失敗，請重新整理後再試。
    </p>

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
              <h2 class="font-semibold text-gray-900">第 {{ meetingData.meetings.length - index }} 次技術會議</h2>
              <span
                class="rounded-md px-2 py-1 text-xs font-medium"
                :class="isMeetingCompleted(meeting)
                  ? 'bg-green-50 text-green-700'
                  : 'bg-amber-50 text-amber-700'"
              >
                {{ isMeetingCompleted(meeting) ? '已簽署完成' : '未完成簽署' }}
              </span>
            </div>
            <p class="mt-1 text-sm text-gray-500">
              會議時間：{{ formatDateTime(meeting.meetingAt) }}
            </p>
            <p class="mt-1 text-xs text-gray-400">
              建立於 {{ formatDateTime(meeting.createdAt) }}<span v-if="meeting.createdBy?.name">，建立人 {{ meeting.createdBy.name }}</span>
            </p>
          </div>
          <button
            v-if="!isMeetingCompleted(meeting)"
            type="button"
            :disabled="uploadingMeetingId !== null"
            class="inline-flex shrink-0 items-center justify-center gap-1 rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:border-teal-300 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
            @click="openEditModal(meeting)"
          >
            <LucideCalendarClock class="h-4 w-4" />
            修改時間
          </button>
        </div>

        <div class="mt-4 border-t border-gray-100 pt-4">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0">
              <p class="mb-1 text-xs font-medium text-gray-500">技術會議紀錄</p>
              <template v-if="meeting.operationsFile">
                <p class="truncate text-sm font-medium text-gray-800">{{ meeting.operationsFile.name }}</p>
                <p v-if="formatSize(meeting.operationsFile.size)" class="text-xs text-gray-400">
                  {{ formatSize(meeting.operationsFile.size) }}
                </p>
                <p v-if="meeting.operationsFile.missing" class="mt-1 text-xs font-medium text-amber-700">
                  附件已於結案後清除
                </p>
              </template>
              <p v-else class="text-sm text-amber-700">尚未上傳簽署完成的技術會議紀錄</p>
            </div>

            <div class="flex shrink-0 flex-wrap items-center gap-2">
              <a
                v-if="meeting.operationsFile && !meeting.operationsFile.missing"
                :href="`/api/files/${encodeURIComponent(meeting.operationsFile.id)}/download`"
                class="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:border-teal-300 hover:text-teal-700"
              >
                <LucideDownload class="h-4 w-4" />
                下載
              </a>
              <label
                v-if="!meeting.operationsFile?.missing"
                :for="`operations-meeting-file-${meeting.id}`"
                class="inline-flex cursor-pointer items-center gap-1 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
                :class="uploadingMeetingId !== null ? 'pointer-events-none opacity-50' : ''"
              >
                <LucideLoader2 v-if="uploadingMeetingId === meeting.id" class="h-4 w-4 animate-spin" />
                <LucideUpload v-else class="h-4 w-4" />
                {{ uploadingMeetingId === meeting.id
                  ? '上傳中'
                  : meeting.operationsFile ? '替換紀錄' : '上傳紀錄' }}
              </label>
              <input
                v-if="!meeting.operationsFile?.missing"
                :id="`operations-meeting-file-${meeting.id}`"
                type="file"
                accept="application/pdf,.pdf"
                class="sr-only"
                :disabled="uploadingMeetingId !== null"
                @change="selectMeetingFile(meeting, $event)"
              />
            </div>
          </div>

          <p class="mt-2 text-xs text-gray-500">僅限 PDF，檔案上限 25MB；重新上傳會替換原紀錄。</p>
          <p v-if="uploadErrors[meeting.id]" class="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {{ uploadErrors[meeting.id] }}
          </p>
        </div>
      </article>
    </div>

    <Teleport to="body">
      <div
        v-if="modalOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="closeModal()"
      >
        <div class="w-full max-w-lg rounded-lg bg-white shadow-xl">
          <div class="flex items-start justify-between border-b border-gray-100 px-5 py-4">
            <div>
              <h2 class="text-lg font-semibold text-gray-900">{{ editingMeeting ? '修改會議時間' : '新增會議' }}</h2>
              <p class="mt-1 text-sm text-gray-500">
                {{ editingMeeting
                  ? '尚未上傳技術會議紀錄前，可調整本次會議時間。'
                  : '設定本次技術會議時間，建立後可再上傳簽署紀錄。' }}
              </p>
            </div>
            <button
              type="button"
              class="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              title="關閉"
              @click="closeModal()"
            >
              <LucideX class="h-5 w-5" />
            </button>
          </div>

          <div class="space-y-5 px-5 py-5">
            <div>
              <p class="mb-2 text-sm font-medium text-gray-700">技術會議時間</p>
              <FormDateTimeInput
                v-model="meetingDateTime"
                required
                :allowed-minutes="meetingAllowedMinutes"
                default-hour="09"
                default-minute="00"
                class="w-full"
              />
              <p v-if="minimumMeetingTime(editingMeeting)" class="mt-2 text-xs text-gray-500">
                時間必須晚於前一次會議：{{ formatDateTime(minimumMeetingTime(editingMeeting)?.toISOString()) }}
              </p>
            </div>

            <p v-if="submitError" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {{ submitError }}
            </p>
          </div>

          <div class="flex justify-end gap-3 border-t border-gray-100 px-5 py-4">
            <button
              type="button"
              :disabled="saving"
              class="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              @click="closeModal()"
            >
              取消
            </button>
            <button
              type="button"
              :disabled="!meetingDateTime || saving"
              class="inline-flex items-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              @click="saveMeetingTime"
            >
              <LucideLoader2 v-if="saving" class="h-4 w-4 animate-spin" />
              {{ editingMeeting ? '儲存時間' : '新增會議' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
