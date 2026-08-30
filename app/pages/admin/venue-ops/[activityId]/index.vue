<script setup lang="ts">
import dayjs from 'dayjs'
import { getVenueNames } from '~~/shared/constants/venues'
import type { CoordinationMeetingRecord } from '~~/shared/types/coordination-meeting'
import { activityCaseProgressClass, activityCaseProgressLabel, type ActivityCaseProgress } from '~~/shared/utils/activity-case-progress'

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

interface ActivityAssignment {
  id: string
  assignee?: {
    id: string
    name: string
  } | null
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
  caseProgress?: ActivityCaseProgress
  fireProtectionPlanExempt?: boolean
  fireIsolation?: {
    needsFireIsolation?: boolean | null
    siteManager?: { name?: string | null, phone?: string | null } | null
    isolationSchedules?: Array<{
      venueId?: string | null
      venueName?: string | null
      periods?: Array<{ startTime?: string | null, endTime?: string | null }> | null
    }> | null
  } | null
  attachments?: ActivityAttachment[]
  attachmentsPurged?: boolean
  attachmentsPurgeMessage?: string | null
  assignments?: ActivityAssignment[]
  coordinationMeetings?: CoordinationMeetingRecord[]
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
const selectedDate = computed(() => {
  const date = Array.isArray(route.query.date) ? route.query.date[0] : route.query.date
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : ''
})
const venueOpsListRoute = computed(() => {
  const date = Array.isArray(route.query.date) ? route.query.date[0] : route.query.date

  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? { path: '/admin/venue-ops', query: { date } }
    : { path: '/admin/venue-ops' }
})

const { data: activity, status, error } = useFetch<ActivityDetail>(
  computed(() => `/api/admin/venue-ops/activities/${activityId.value}`),
)

const { data: vehicleSection } = useFetch<VehicleSectionPayload>(
  computed(() => `/api/applications/${activityId.value}/vehicle`),
)

const { data: personnelSection } = useFetch<PersonnelSectionPayload>(
  computed(() => `/api/applications/${activityId.value}/personnel`),
)

const venueText = computed(() => {
  const names = getVenueNames(activity.value?.venueIds || [])
  if (names.length) return names.join('、')
  return activity.value?.venueName || '-'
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

function assigneeNames(activityDetail?: ActivityDetail | null) {
  const names = activityDetail?.assignments
    ?.map(assignment => assignment.assignee?.name?.trim())
    .filter((name): name is string => Boolean(name)) ?? []

  return [...new Set(names)].join('、') || '尚未指派'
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
          <NuxtLink :to="venueOpsListRoute" class="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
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
            <div class="flex flex-wrap items-center gap-1.5 sm:justify-end">
              <span class="inline-flex min-w-0 items-center gap-1 rounded-md bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-700 ring-1 ring-inset ring-teal-100">
                <LucideUserRound class="h-3.5 w-3.5 shrink-0" />
                <span class="truncate">指派人員：{{ assigneeNames(activity) }}</span>
              </span>
              <span class="inline-flex w-fit rounded-md bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600">
                活動編碼 #{{ activity.id }}
              </span>
            </div>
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

      <FireIsolationSummary
        :fire-isolation="activity.fireIsolation"
        :move-in-start-date="activity.moveInStartDate"
        :move-out-end-date="activity.moveOutEndDate"
      />

      <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-base font-semibold text-gray-900">活動進階資訊</h2>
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

        <p
          v-if="activity.attachmentsPurged"
          class="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800"
        >
          {{ activity.attachmentsPurgeMessage || '已超過結案兩個月後，資料已被刪除' }}
        </p>

        <div v-else-if="activity.attachments?.length" class="grid gap-2 lg:grid-cols-2">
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
      </section>

      <ReadOnlyCoordinationMeetings
        :meetings="activity.coordinationMeetings || []"
        :attachments-purged="activity.attachmentsPurged"
        :attachments-purge-message="activity.attachmentsPurgeMessage"
      />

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
        base-path="/admin/venue-ops"
        :date="selectedDate"
      />
    </template>
  </div>
</template>
