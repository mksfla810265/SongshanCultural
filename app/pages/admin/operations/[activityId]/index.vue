<script setup lang="ts">
import dayjs from 'dayjs'
import { getVenueNames } from '~~/shared/constants/venues'
import { activityCaseProgressClass, activityCaseProgressLabel, type ActivityCaseProgress } from '~~/shared/utils/activity-case-progress'
import FormDateInput from '~/components/form/FormDateInput.vue'

definePageMeta({ layout: 'admin' })

interface ActivityAttachment {
  id: string
  fileId?: string
  section: string
  label: string
  name: string
  filename?: string
  size?: number
  mimeType?: string
  missing?: boolean
}

interface CoordinationMeeting {
  sequence?: number | null
  meetingAt?: string | null
  submissionDueAt?: string | null
  setAt?: string | null
  setBy?: {
    name?: string | null
  } | null
}

interface CoordinationMeetingRecord {
  id: string
  meetingAt?: string | null
  submissionDueAt?: string | null
  applicantSubmittedAt?: string | null
  status: 'awaiting_signature' | 'completed'
}

interface CoordinationMeetingTimeline {
  canCreate: boolean
  canSetNextMeeting: boolean
  meetings: CoordinationMeetingRecord[]
}

interface ActivityDetail {
  id: string
  activityName?: string
  organizationName?: string
  venueId?: string
  venueIds?: string[]
  venueName?: string
  moveInStartDate?: string
  moveInEndDate?: string
  activityStartDate?: string
  activityEndDate?: string
  moveOutStartDate?: string
  moveOutEndDate?: string
  activityType?: string
  admissionType?: string
  activityDescription?: string
  businessContacts?: PersonnelEntry[] | null
  primaryContact?: {
    name?: string | null
    phone?: string | null
  } | null
  vehicle?: {
    responsiblePerson?: string | null
    contactPhone?: string | null
    licensePlates?: Array<string | {
      plateNumber?: string
    }>
    updatedAt?: string | null
  }
  vehicleUpdatedAt?: string | null
  licensePlates?: Array<string | {
    plateNumber?: string
  }>
  coordinationMeeting?: CoordinationMeeting
  caseProgress?: ActivityCaseProgress
  fireProtectionPlanExempt?: boolean
  attachments?: ActivityAttachment[]
}

type LicensePlateSource = Array<string | {
  plateNumber?: string
}>

interface VehicleSection {
  responsiblePerson?: string | null
  contactPhone?: string | null
  licensePlates?: LicensePlateSource
  updatedAt?: string | null
  updated_at?: string | null
}

interface VehicleSectionPayload extends VehicleSection {
  vehicle?: VehicleSection
  data?: VehicleSection | {
    vehicle?: VehicleSection
  }
}

interface PersonnelEntry {
  name?: string | null
  phone?: string | null
  responsibility?: string | null
}

interface PersonnelSectionPayload {
  personnel?: PersonnelEntry[] | null
  data?: {
    personnel?: PersonnelEntry[] | null
  } | null
}

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)
const selectedDate = computed(() => routeDate(route.query.date) || dayjs().format('YYYY-MM-DD'))
const operationsListRoute = computed(() => {
  const date = Array.isArray(route.query.date) ? route.query.date[0] : route.query.date

  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? { path: '/admin/operations', query: { date } }
    : { path: '/admin/operations' }
})

const { data: activity, status, error, refresh: refreshActivity } = useFetch<ActivityDetail>(
  computed(() => `/api/admin/venue-ops/activities/${activityId.value}`),
)

const {
  data: meetingTimeline,
  status: meetingTimelineStatus,
  error: meetingTimelineError,
  refresh: refreshMeetingTimeline,
} = useFetch<CoordinationMeetingTimeline>(
  computed(() => `/api/admin/operations/activities/${activityId.value}/coordination-meetings`),
  { default: () => ({ canCreate: false, canSetNextMeeting: false, meetings: [] }) },
)

const meetingDateInput = ref('')
const meetingHourInput = ref('09')
const meetingMinuteInput = ref('00')
const submissionDueDateInput = ref('')
const submissionDueHourInput = ref('17')
const submissionDueMinuteInput = ref('00')
const meetingSaving = ref(false)
const meetingError = ref('')
const meetingModalOpen = ref(false)
const meetingHourOptions = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'))
const meetingMinuteOptions = ['00', '10', '20', '30', '40', '50']
const timelineMeetings = computed(() => meetingTimeline.value?.meetings ?? [])
const latestMeeting = computed(() => timelineMeetings.value[0] ?? null)
const canSetNextMeeting = computed(() => (
  meetingTimelineStatus.value !== 'pending'
  && !meetingTimelineError.value
  && Boolean(meetingTimeline.value?.canSetNextMeeting)
))
const currentScheduleMatchesLatest = computed(() => Boolean(
  activity.value?.coordinationMeeting?.meetingAt
  && latestMeeting.value?.meetingAt
  && dayjs(activity.value.coordinationMeeting.meetingAt).isSame(dayjs(latestMeeting.value.meetingAt)),
))
const isStartingNextMeeting = computed(() => (
  currentScheduleMatchesLatest.value && latestMeeting.value?.status === 'completed'
))
const meetingFormSequence = computed(() => (
  isStartingNextMeeting.value
    ? timelineMeetings.value.length + 1
    : activity.value?.coordinationMeeting?.sequence
))
const meetingSettingButtonLabel = computed(() => {
  return isStartingNextMeeting.value ? '設定下次時間' : '設定時間'
})

const { data: vehicleSection } = useFetch<VehicleSectionPayload>(
  computed(() => `/api/applications/${activityId.value}/vehicle`),
)

const { data: personnelSection } = useFetch<PersonnelSectionPayload>(
  computed(() => `/api/applications/${activityId.value}/personnel`),
)

const venueText = computed(() => {
  if (activity.value?.venueName) return activity.value.venueName
  const names = getVenueNames(activity.value?.venueIds || [])
  return names.length ? names.join('、') : '-'
})

const personnelRows = computed(() => {
  const entries = personnelSection.value?.personnel ?? personnelSection.value?.data?.personnel ?? []
  return entries
    .map((entry) => ({
      name: entry?.name?.trim() ?? '',
      phone: entry?.phone?.trim() ?? '',
      responsibility: entry?.responsibility?.trim() ?? '',
    }))
    .filter((entry) => entry.name || entry.phone || entry.responsibility)
})

const licensePlateRows = computed(() => normalizeLicensePlates(getLicensePlateSource()))

const vehicleContact = computed(() => {
  const vehiclePayload = vehicleSection.value
  const vehicleData = vehiclePayload?.data

  return {
    responsiblePerson: (
      activity.value?.vehicle?.responsiblePerson
      ?? vehiclePayload?.responsiblePerson
      ?? vehiclePayload?.vehicle?.responsiblePerson
      ?? vehicleData?.responsiblePerson
      ?? vehicleData?.vehicle?.responsiblePerson
      ?? ''
    ).trim(),
    contactPhone: (
      activity.value?.vehicle?.contactPhone
      ?? vehiclePayload?.contactPhone
      ?? vehiclePayload?.vehicle?.contactPhone
      ?? vehicleData?.contactPhone
      ?? vehicleData?.vehicle?.contactPhone
      ?? ''
    ).trim(),
  }
})

const hasLicensePlates = computed(() => licensePlateRows.value.length > 0)

const licensePlateUpdatedAt = computed(() =>
  activity.value?.vehicleUpdatedAt
  ?? activity.value?.vehicle?.updatedAt
  ?? vehicleSection.value?.updatedAt
  ?? vehicleSection.value?.updated_at
  ?? vehicleSection.value?.vehicle?.updatedAt
  ?? vehicleSection.value?.vehicle?.updated_at
  ?? null,
)

const licensePlateUpdatedAtText = computed(() => formatDateTime(licensePlateUpdatedAt.value))

function routeDate(value: unknown) {
  const dateText = Array.isArray(value) ? value[0] : value
  if (typeof dateText !== 'string') return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return null
  const date = dayjs(dateText)
  return date.isValid() && date.format('YYYY-MM-DD') === dateText ? dateText : null
}

function dateRange(start?: string, end?: string) {
  if (!start && !end) return '-'
  return `${start || '-'} ~ ${end || '-'}`
}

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

function downloadUrl(attachment: ActivityAttachment) {
  return `/api/files/${attachment.fileId || attachment.id}/download`
}

function businessContactRows(activityDetail?: ActivityDetail | null) {
  return (activityDetail?.businessContacts ?? [])
    .map((entry) => ({
      name: entry?.name?.trim() ?? '',
      phone: entry?.phone?.trim() ?? '',
    }))
    .filter((entry) => entry.name || entry.phone)
}

function primaryContactName(activityDetail?: ActivityDetail | null) {
  const names = businessContactRows(activityDetail)
    .map(contact => contact.name)
    .filter(Boolean)

  if (names.length) return names.join('、')

  return activityDetail?.primaryContact?.name || '-'
}

function primaryContactPhone(activityDetail?: ActivityDetail | null) {
  const phones = businessContactRows(activityDetail)
    .map(contact => contact.phone)
    .filter(Boolean)

  if (phones.length) return phones.join('、')

  return activityDetail?.primaryContact?.phone || '-'
}

function getLicensePlateSource(): LicensePlateSource | undefined {
  const vehiclePayload = vehicleSection.value
  const vehicleData = vehiclePayload?.data

  return activity.value?.vehicle?.licensePlates
    ?? activity.value?.licensePlates
    ?? vehiclePayload?.licensePlates
    ?? vehiclePayload?.vehicle?.licensePlates
    ?? vehicleData?.licensePlates
    ?? vehicleData?.vehicle?.licensePlates
}

function normalizeLicensePlates(value: LicensePlateSource | undefined) {
  if (!Array.isArray(value)) return []

  return value
    .map((item) => {
      if (typeof item === 'string') return item.trim()
      return item?.plateNumber?.trim() ?? ''
    })
    .filter(Boolean)
}

async function downloadLicensePlates() {
  if (!hasLicensePlates.value || import.meta.server) return

  const XLSX = await import('xlsx')
  const rows = [
    ['car_plate_number'],
    ...licensePlateRows.value.map(plate => [plate]),
  ]
  const worksheet = XLSX.utils.aoa_to_sheet(rows)
  worksheet['!cols'] = [
    { wch: 20 },
  ]
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'license_plates')
  const contactWorksheet = XLSX.utils.aoa_to_sheet([
    ['responsible_person', vehicleContact.value.responsiblePerson],
    ['contact_phone', vehicleContact.value.contactPhone],
  ])
  contactWorksheet['!cols'] = [
    { wch: 22 },
    { wch: 24 },
  ]
  XLSX.utils.book_append_sheet(workbook, contactWorksheet, 'contact_info')
  const data = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
  const blob = new Blob([data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const filenameParts = [
    activity.value?.organizationName,
    activity.value?.activityName,
    'car_plates',
    licensePlateUpdatedAt.value ? dayjs(licensePlateUpdatedAt.value).format('YYYYMMDD_HHmm') : null,
  ].filter(Boolean)

  link.href = url
  link.download = `${filenameParts.join('_').replace(/[\\/:*?"<>|]/g, '_')}.xlsx`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function roundUpToTenMinutes(value: dayjs.Dayjs) {
  const remainder = value.minute() % 10
  return (remainder ? value.add(10 - remainder, 'minute') : value)
    .second(0)
    .millisecond(0)
}

function setMeetingInputParts(value: dayjs.Dayjs) {
  meetingDateInput.value = value.format('YYYY-MM-DD')
  meetingHourInput.value = value.format('HH')
  meetingMinuteInput.value = value.format('mm')
}

function setSubmissionDueInputParts(value: dayjs.Dayjs) {
  submissionDueDateInput.value = value.format('YYYY-MM-DD')
  submissionDueHourInput.value = value.format('HH')
  submissionDueMinuteInput.value = value.format('mm')
}

function defaultMeetingTime() {
  const baseDate = dayjs(selectedDate.value)
  if (baseDate.isSame(dayjs(), 'day')) {
    return roundUpToTenMinutes(dayjs())
  }

  return baseDate.hour(9).minute(0).second(0).millisecond(0)
}

function dateTimePayload(date: string, hour: string, minute: string) {
  if (!date) return null
  return `${date}T${hour}:${minute}`
}

function normalizeCoordinationMeetingPayload(
  payload: unknown,
  fallbackMeetingAt: string | null,
  fallbackSubmissionDueAt: string | null,
): CoordinationMeeting {
  const data = payload as any
  const meeting = data?.coordinationMeeting ?? data?.data?.coordinationMeeting ?? data?.data ?? data

  return {
    sequence: meeting?.sequence ?? null,
    meetingAt: meeting?.meetingAt ?? fallbackMeetingAt,
    submissionDueAt: meeting?.submissionDueAt ?? fallbackSubmissionDueAt,
    setAt: meeting?.setAt ?? data?.setAt ?? null,
    setBy: meeting?.setBy ?? data?.setBy ?? null,
  }
}

function openMeetingModal() {
  if (!canSetNextMeeting.value) return

  setMeetingInputParts(
    activity.value?.coordinationMeeting?.meetingAt && !isStartingNextMeeting.value
      ? dayjs(activity.value.coordinationMeeting.meetingAt)
      : defaultMeetingTime(),
  )
  if (activity.value?.coordinationMeeting?.submissionDueAt && !isStartingNextMeeting.value) {
    setSubmissionDueInputParts(dayjs(activity.value.coordinationMeeting.submissionDueAt))
  }
  else {
    submissionDueDateInput.value = ''
    submissionDueHourInput.value = '17'
    submissionDueMinuteInput.value = '00'
  }
  meetingError.value = ''
  meetingModalOpen.value = true
}

function closeMeetingModal(force = false) {
  if (meetingSaving.value && !force) return
  meetingModalOpen.value = false
  meetingDateInput.value = ''
  meetingHourInput.value = '09'
  meetingMinuteInput.value = '00'
  submissionDueDateInput.value = ''
  submissionDueHourInput.value = '17'
  submissionDueMinuteInput.value = '00'
  meetingError.value = ''
}

async function saveMeetingTime() {
  if (!activity.value) return

  meetingSaving.value = true
  meetingError.value = ''

  try {
    const meetingAt = dateTimePayload(meetingDateInput.value, meetingHourInput.value, meetingMinuteInput.value)
    const submissionDueAt = dateTimePayload(
      submissionDueDateInput.value,
      submissionDueHourInput.value,
      submissionDueMinuteInput.value,
    )
    const payload = await $fetch<unknown>(`/api/admin/operations/activities/${activityId.value}/coordination-meeting`, {
      method: 'POST',
      body: {
        meetingAt,
        submissionDueAt,
      },
    })
    activity.value.coordinationMeeting = normalizeCoordinationMeetingPayload(payload, meetingAt, submissionDueAt)
    closeMeetingModal(true)
    await Promise.all([refreshActivity(), refreshMeetingTimeline()])
  } catch (error: any) {
    meetingError.value = error?.data?.message || error?.message || '儲存技術會議及繳件時間失敗'
  } finally {
    meetingSaving.value = false
  }
}

</script>

<template>
  <div class="space-y-6">
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <p v-else-if="error" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      活動詳情載入失敗
    </p>

    <template v-else-if="activity">
      <div>
        <div class="mb-3 flex flex-wrap gap-2">
          <NuxtLink :to="operationsListRoute" class="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
            <LucideArrowLeft class="h-4 w-4" />
            返回上一頁
          </NuxtLink>
        </div>

        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 class="text-2xl font-bold text-gray-900">{{ activity.activityName || '未命名活動' }}</h1>
            <p class="mt-1 text-sm text-gray-500">{{ activity.organizationName || '-' }}</p>
          </div>
          <div class="flex flex-col items-start gap-2 sm:items-end">
            <span class="inline-flex w-fit rounded-md bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600">
              活動編碼 #{{ activity.id }}
            </span>
            <span
              class="inline-flex w-fit rounded-md px-2.5 py-1 text-xs font-semibold ring-1"
              :class="activityCaseProgressClass(activity.caseProgress)"
            >
              {{ activityCaseProgressLabel(activity.caseProgress) }}
            </span>
            <p v-if="activity.caseProgress?.description" class="max-w-xs text-left text-xs text-gray-500 sm:text-right">
              {{ activity.caseProgress.description }}
            </p>
          </div>
        </div>
      </div>

      <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-base font-semibold text-gray-900">活動基本資訊</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span class="text-xs text-gray-400">活動日期</span>
            <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.activityStartDate, activity.activityEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">進場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.moveInStartDate, activity.moveInEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">撤場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.moveOutStartDate, activity.moveOutEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">租用場地</span>
            <p class="text-sm font-medium text-gray-700">{{ venueText }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">主要聯絡人</span>
            <p class="text-sm font-medium text-gray-700">{{ primaryContactName(activity) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">聯絡電話</span>
            <p class="text-sm font-medium text-gray-700">{{ primaryContactPhone(activity) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">活動類型</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.activityType || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">入場方式</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.admissionType || '-' }}</p>
          </div>
          <div class="sm:col-span-2 lg:col-span-4">
            <span class="text-xs text-gray-400">活動說明</span>
            <p class="mt-1 whitespace-pre-line text-sm text-gray-700">{{ activity.activityDescription || '-' }}</p>
          </div>
        </div>

        <div class="mt-5 border-t border-gray-100 pt-5">
          <h3 class="mb-3 text-sm font-semibold text-gray-900">負責人員名單</h3>
          <div v-if="personnelRows.length" class="grid gap-3 lg:grid-cols-2">
            <div
              v-for="(person, index) in personnelRows"
              :key="index"
              class="grid gap-3 rounded-md bg-gray-50 p-4 sm:grid-cols-3"
            >
              <div>
                <span class="text-xs text-gray-400">姓名</span>
                <p class="text-sm font-medium text-gray-700">{{ person.name || '-' }}</p>
              </div>
              <div>
                <span class="text-xs text-gray-400">手機號碼</span>
                <p class="text-sm font-medium text-gray-700">{{ person.phone || '-' }}</p>
              </div>
              <div>
                <span class="text-xs text-gray-400">負責事務</span>
                <p class="text-sm font-medium text-gray-700">{{ person.responsibility || '-' }}</p>
              </div>
            </div>
          </div>
          <p v-else class="text-sm font-medium text-gray-700">-</p>
        </div>
      </section>

      <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-base font-semibold text-gray-900">活動進階資訊</h2>
        <div class="grid gap-6 lg:grid-cols-[minmax(18rem,24rem)_1fr]">
          <div>
            <div class="mb-3 flex items-center gap-2">
              <LucideCalendarClock class="h-4 w-4 text-teal-700" />
              <h3 class="text-sm font-semibold text-gray-900">
                {{ activity.coordinationMeeting?.sequence
                  ? `第 ${activity.coordinationMeeting.sequence} 次技術會議資訊`
                  : '技術會議資訊' }}
              </h3>
            </div>

            <div class="flex w-full flex-col gap-3 rounded-md border border-gray-200 bg-gray-50 px-3 py-3 sm:flex-row sm:items-center sm:justify-between lg:flex-col lg:items-start xl:flex-row xl:items-center">
              <div class="space-y-3">
                <div>
                  <p class="text-xs text-gray-500">技術會議時間</p>
                  <p class="mt-1 text-sm font-medium text-gray-800">
                    <span v-if="activity.coordinationMeeting?.meetingAt">
                      {{ formatDateTime(activity.coordinationMeeting.meetingAt) }}
                    </span>
                    <span v-else>尚未公告</span>
                  </p>
                </div>
                <div class="border-t border-gray-200 pt-3">
                  <p class="text-xs text-gray-500">繳件時間</p>
                  <p class="mt-1 text-sm font-medium text-gray-800">
                    <span v-if="activity.coordinationMeeting?.submissionDueAt">
                      {{ formatDateTime(activity.coordinationMeeting.submissionDueAt) }}
                    </span>
                    <span v-else>尚未公告</span>
                  </p>
                </div>
                <p v-if="activity.coordinationMeeting?.setBy?.name" class="mt-1 text-xs text-gray-500">
                  由 {{ activity.coordinationMeeting.setBy.name }} 發起
                </p>
              </div>

              <button
                type="button"
                class="inline-flex w-fit items-center gap-2 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-gray-300"
                :disabled="!canSetNextMeeting"
                :title="meetingTimelineError
                  ? '無法確認會議紀錄狀態，請重新整理後再試'
                  : latestMeeting?.status === 'awaiting_signature'
                    ? '活動單位尚未回傳目前的會議紀錄'
                    : undefined"
                @click="openMeetingModal"
              >
                <LucideCalendarClock class="h-4 w-4" />
                {{ meetingSettingButtonLabel }}
              </button>
            </div>

            <div
              v-if="latestMeeting?.status === 'awaiting_signature'"
              class="mt-3 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
            >
              <LucideClock3 class="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>目前會議紀錄尚未回傳，完成回傳後才能設定下一次會議。</span>
            </div>

            <div class="mt-5 border-t border-gray-100 pt-4">
              <div class="mb-3 flex items-center justify-between gap-3">
                <div class="flex items-center gap-2">
                  <LucideHistory class="h-4 w-4 text-teal-700" />
                  <h3 class="text-sm font-semibold text-gray-900">歷次會議時間軸</h3>
                </div>
                <NuxtLink
                  :to="`/admin/operations/${activityId}/meeting`"
                  class="text-xs font-medium text-teal-700 hover:text-teal-800"
                >
                  完整紀錄
                </NuxtLink>
              </div>

              <div v-if="meetingTimelineStatus === 'pending'" class="flex items-center gap-2 py-3 text-xs text-gray-500">
                <LucideLoader2 class="h-4 w-4 animate-spin" />
                載入會議紀錄中
              </div>
              <p v-else-if="meetingTimelineError" class="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
                會議時間軸載入失敗，請重新整理後再試。
              </p>
              <p v-else-if="!timelineMeetings.length" class="py-2 text-xs text-gray-500">
                尚無過往會議紀錄
              </p>
              <ol v-else>
                <li
                  v-for="(meeting, index) in timelineMeetings"
                  :key="meeting.id"
                  class="flex gap-3"
                >
                  <div class="flex w-5 shrink-0 flex-col items-center">
                    <span
                      class="flex h-5 w-5 items-center justify-center rounded-full ring-4 ring-white"
                      :class="meeting.status === 'completed' ? 'bg-teal-600 text-white' : 'bg-amber-100 text-amber-700'"
                    >
                      <LucideCheck v-if="meeting.status === 'completed'" class="h-3 w-3" />
                      <LucideClock3 v-else class="h-3 w-3" />
                    </span>
                    <span
                      v-if="index < timelineMeetings.length - 1"
                      class="min-h-8 w-px flex-1 bg-gray-200"
                    />
                  </div>
                  <div class="min-w-0 flex-1 pb-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="text-sm font-medium text-gray-800">
                        第 {{ timelineMeetings.length - index }} 次技術會議
                      </p>
                      <span
                        class="rounded-full px-2 py-0.5 text-[11px] font-medium"
                        :class="meeting.status === 'completed'
                          ? 'bg-teal-50 text-teal-700'
                          : 'bg-amber-50 text-amber-700'"
                      >
                        {{ meeting.status === 'completed' ? '已回傳' : '待回傳' }}
                      </span>
                    </div>
                    <p class="mt-1 text-xs text-gray-600">會議：{{ formatDateTime(meeting.meetingAt) }}</p>
                    <p v-if="meeting.submissionDueAt" class="mt-0.5 text-xs text-gray-500">
                      繳件：{{ formatDateTime(meeting.submissionDueAt) }}
                    </p>
                    <p v-if="meeting.applicantSubmittedAt" class="mt-0.5 text-xs text-teal-700">
                      回傳：{{ formatDateTime(meeting.applicantSubmittedAt) }}
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          </div>

          <div>
            <div class="mb-3 flex items-center gap-2">
              <LucidePaperclip class="h-4 w-4 text-teal-700" />
              <h3 class="text-sm font-semibold text-gray-900">附件</h3>
            </div>

            <div
              v-if="activity.fireProtectionPlanExempt"
              class="mb-3 flex items-start gap-2 rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-teal-800"
            >
              <LucideCircleCheck class="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p class="text-sm font-medium">本申請案所有場地活動期間皆未滿七日</p>
                <p class="mt-0.5 text-xs text-teal-700">消防防護計畫檔案免上傳。</p>
              </div>
            </div>

            <div v-if="activity.attachments?.length" class="grid gap-2">
              <div
                v-for="attachment in activity.attachments"
                :key="`${attachment.label}-${attachment.id}`"
                class="flex items-center justify-between gap-3 rounded-md border border-gray-200 px-3 py-2"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-gray-800">
                    {{ attachment.label }}：{{ attachment.name }}
                  </p>
                  <p class="mt-0.5 text-xs text-gray-500">
                    {{ attachment.section }}
                    <span v-if="formatSize(attachment.size)"> · {{ formatSize(attachment.size) }}</span>
                    <span v-if="attachment.missing" class="text-red-600"> · 檔案不存在</span>
                  </p>
                </div>

                <a
                  v-if="!attachment.missing"
                  :href="downloadUrl(attachment)"
                  :download="attachment.name"
                  class="inline-flex shrink-0 items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:border-teal-300 hover:text-teal-700"
                >
                  <LucideDownload class="h-3.5 w-3.5" />
                  下載
                </a>
              </div>
            </div>

            <p v-else-if="!activity.fireProtectionPlanExempt" class="text-sm text-gray-500">尚無附件</p>
          </div>
        </div>
      </section>

      <section>
        <h2 class="mb-3 text-base font-semibold text-gray-900">下載項目</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            class="rounded-lg border border-gray-200 bg-white p-5 text-left shadow-sm transition-all hover:border-teal-200 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-gray-200 disabled:hover:shadow-sm"
            :disabled="!hasLicensePlates"
            @click="downloadLicensePlates"
          >
            <LucideDownload class="h-6 w-6 text-teal-600" />
            <h3 class="mt-3 font-semibold text-gray-900">下載車輛車牌資料</h3>
            <p class="mt-1 text-sm text-gray-500">
              {{ hasLicensePlates ? `共 ${licensePlateRows.length} 筆車牌資料` : '尚無已填寫車牌資料' }}
            </p>
            <div v-if="hasLicensePlates" class="mt-2 space-y-0.5 text-xs text-gray-500">
              <p>車輛負責人員：{{ vehicleContact.responsiblePerson || '-' }}</p>
              <p>聯絡電話：{{ vehicleContact.contactPhone || '-' }}</p>
            </div>
            <p v-if="hasLicensePlates && licensePlateUpdatedAt" class="mt-1 text-xs text-gray-400">
              最後更新：{{ licensePlateUpdatedAtText }}
            </p>
          </button>
        </div>
      </section>

      <OperationItems
        :activity-id="activityId"
        base-path="/admin/operations"
        :date="selectedDate"
      />
    </template>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="meetingModalOpen"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          @click.self="closeMeetingModal()"
        >
          <div class="modal-panel w-full max-w-md rounded-lg bg-white shadow-xl">
            <div class="border-b border-gray-100 px-5 py-4">
              <div class="flex items-start justify-between gap-4">
                <div>
                  <h2 class="text-lg font-semibold text-gray-900">
                    {{ meetingFormSequence
                      ? `設定第 ${meetingFormSequence} 次技術會議與繳件時間`
                      : '設定技術會議與繳件時間' }}
                  </h2>
                  <p class="mt-1 text-sm text-gray-500">{{ activity?.activityName || '未命名活動' }}</p>
                </div>
                <button
                  type="button"
                  class="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                  @click="closeMeetingModal()"
                >
                  <LucideX class="h-5 w-5" />
                </button>
              </div>
            </div>

            <div class="space-y-4 px-5 py-4">
              <div>
                <p class="mb-2 text-sm font-semibold text-gray-800">技術會議時間</p>
                <div class="grid gap-3 sm:grid-cols-[1fr_6rem_6rem]">
                  <div>
                    <span class="mb-1 block text-sm font-medium text-gray-700">日期</span>
                    <FormDateInput
                      v-model="meetingDateInput"
                      class="w-full"
                    />
                  </div>

                  <div>
                    <span class="mb-1 block text-sm font-medium text-gray-700">時</span>
                    <select
                      v-model="meetingHourInput"
                      class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    >
                      <option v-for="hour in meetingHourOptions" :key="hour" :value="hour">
                        {{ hour }}
                      </option>
                    </select>
                  </div>

                  <div>
                    <span class="mb-1 block text-sm font-medium text-gray-700">分</span>
                    <select
                      v-model="meetingMinuteInput"
                      class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    >
                      <option v-for="minute in meetingMinuteOptions" :key="minute" :value="minute">
                        {{ minute }}
                      </option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <div class="mb-2">
                  <p class="text-sm font-semibold text-gray-800">繳件時間</p>
                  <p class="mt-0.5 text-xs text-gray-500">未指定繳件時間時可留空。</p>
                </div>
                <div class="grid gap-3 sm:grid-cols-[1fr_6rem_6rem]">
                  <div>
                    <span class="mb-1 block text-sm font-medium text-gray-700">日期</span>
                    <FormDateInput
                      v-model="submissionDueDateInput"
                      class="w-full"
                    />
                  </div>

                  <div>
                    <span class="mb-1 block text-sm font-medium text-gray-700">時</span>
                    <select
                      v-model="submissionDueHourInput"
                      class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    >
                      <option v-for="hour in meetingHourOptions" :key="hour" :value="hour">
                        {{ hour }}
                      </option>
                    </select>
                  </div>

                  <div>
                    <span class="mb-1 block text-sm font-medium text-gray-700">分</span>
                    <select
                      v-model="submissionDueMinuteInput"
                      class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    >
                      <option v-for="minute in meetingMinuteOptions" :key="minute" :value="minute">
                        {{ minute }}
                      </option>
                    </select>
                  </div>
                </div>
              </div>

              <p v-if="meetingError" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {{ meetingError }}
              </p>
            </div>

            <div class="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-4">
              <button
                type="button"
                class="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                :disabled="meetingSaving"
                @click="closeMeetingModal()"
              >
                取消
              </button>
              <button
                type="button"
                class="inline-flex items-center gap-2 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                :disabled="meetingSaving"
                @click="saveMeetingTime"
              >
                <LucideLoader2 v-if="meetingSaving" class="h-4 w-4 animate-spin" />
                儲存
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
