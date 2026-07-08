<script setup lang="ts">
import dayjs from 'dayjs'
import { getVenueNames } from '~~/shared/constants/venues'
import type { Role } from '~~/shared/constants/roles'

definePageMeta({ layout: 'admin' })

interface StaffUser {
  id: string
  name: string
  email: string
  role: Role
}

interface ActivityAssignment {
  id: string
  assignee: StaffUser
  assigner?: StaffUser | null
  assignedAt?: string
}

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
  meetingAt?: string | null
  setAt?: string | null
  setBy?: StaffUser | null
}

interface AssignedActivity {
  id: string
  activityName?: string
  organizationName?: string
  email?: string
  account?: string
  loginAccount?: string
  password?: string
  temporaryPassword?: string
  initialPassword?: string
  applicant?: {
    name?: string
    email?: string
    account?: string
  }
  venueIds?: string[]
  venueName?: string
  moveInStartDate?: string
  moveInEndDate?: string
  activityStartDate?: string
  activityEndDate?: string
  moveOutStartDate?: string
  moveOutEndDate?: string
  primaryContact?: {
    name?: string
    phone?: string
    email?: string
  }
  businessContacts?: PersonnelEntry[] | null
  activityType?: string
  admissionType?: string
  activityDescription?: string
  coordinationMeeting?: CoordinationMeeting
  assignments?: ActivityAssignment[]
  attachments?: ActivityAttachment[]
}

interface PersonnelEntry {
  name?: string | null
  phone?: string | null
  responsibility?: string | null
}

const today = dayjs().format('YYYY-MM-DD')
const route = useRoute()
const router = useRouter()
const initialDate = routeDate(route.query.date) || today
const centerDate = ref(initialDate)
const selectedDate = ref(initialDate)
const selectedOrganizationNames = ref<string[]>([])
const slideDirection = ref<'left' | 'right'>('right')
const meetingModalActivity = ref<AssignedActivity | null>(null)
const meetingDateInput = ref('')
const meetingHourInput = ref('09')
const meetingMinuteInput = ref('00')
const meetingSaving = ref(false)
const meetingError = ref('')
const copiedTemplateActivityId = ref('')
const mailTemplateModalActivity = ref<AssignedActivity | null>(null)
const mailTemplateAccountInput = ref('')
const mailTemplatePasswordInput = ref('')
const notificationStore = useNotificationStore()
const meetingHourOptions = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'))
const meetingMinuteOptions = ['00', '10', '20', '30', '40', '50']

const mailTemplatePreview = computed(() => {
  if (!mailTemplateModalActivity.value) return ''
  return buildMailTemplate(
    mailTemplateModalActivity.value,
    mailTemplateAccountInput.value,
    mailTemplatePasswordInput.value,
  )
})

const canCopyMailTemplate = computed(() =>
  Boolean(mailTemplateAccountInput.value.trim() && mailTemplatePasswordInput.value.trim()),
)

const { data: rawActivities, status, error, refresh: refreshActivities } = useFetch<AssignedActivity[]>('/api/admin/operations/assigned-activities', {
  query: computed(() => ({ date: selectedDate.value })),
  watch: [selectedDate],
  default: () => [],
})

const visibleDates = computed(() =>
  Array.from({ length: 7 }, (_, index) => dayjs(centerDate.value).add(index - 3, 'day')),
)

const weekStartDate = computed(() => visibleDates.value[0].format('YYYY-MM-DD'))
const weekEndDate = computed(() => visibleDates.value[6].format('YYYY-MM-DD'))
const selectedDateTitle = computed(() => dayjs(selectedDate.value).format('YYYY/MM/DD'))

const availableOrganizationOptions = computed(() => {
  const options = new Map<string, string>()
  for (const activity of rawActivities.value) {
    const organizationName = activity.organizationName?.trim()
    if (organizationName) {
      const activityName = activity.activityName?.trim() || '未命名活動'
      options.set(organizationName, `${activityName}(${organizationName})`)
    }
  }
  return Array.from(options, ([name, label]) => ({ name, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-Hant'))
})

const availableOrganizationNames = computed(() => availableOrganizationOptions.value.map(option => option.name))

const allOrganizationsSelected = computed(() =>
  availableOrganizationNames.value.length > 0
  && availableOrganizationNames.value.every(organizationName => selectedOrganizationNames.value.includes(organizationName)),
)

const activities = computed(() => {
  if (selectedOrganizationNames.value.length === 0) return []

  return rawActivities.value.filter(activity =>
    selectedOrganizationNames.value.includes(activity.organizationName?.trim() || ''),
  )
})

const { data: activityCounts } = useFetch<Record<string, number>>('/api/admin/operations/assigned-activity-counts', {
  query: computed(() => ({
    startDate: weekStartDate.value,
    endDate: weekEndDate.value,
  })),
  watch: [weekStartDate, weekEndDate],
  default: () => ({}),
})

const { data: assignedActivityTotal } = useFetch<{ total: number }>('/api/admin/operations/assigned-activity-total', {
  query: {
    startDate: today,
  },
  default: () => ({ total: 0 }),
})

const currentAssignedActivityCount = computed(() => assignedActivityTotal.value?.total ?? 0)

watch(selectedDate, (date) => {
  if (routeDate(route.query.date) === date) return

  router.replace({
    query: {
      ...route.query,
      date,
    },
  })
})

watch(
  () => route.query.date,
  (date) => {
    const nextDate = routeDate(date)
    if (!nextDate || nextDate === selectedDate.value) return

    selectedDate.value = nextDate
    centerDate.value = nextDate
  },
)

watch(availableOrganizationNames, (organizationNames) => {
  selectedOrganizationNames.value = [...organizationNames]
}, { immediate: true })

const activityStatusLabels: Record<string, string> = {
  draft: '草稿',
  submitted: '已送出',
  in_review: '審核中',
  approved: '已核准',
  rejected: '已退件',
  completed: '已結案',
  business_verified: '業務已審核',
  venue_verified: '場務已確認',
  operations_assigned: '已指派維運',
  assigned: '已指派',
  in_progress: '處理中',
  closed: '已結案',
}

const activityStatusClasses: Record<string, string> = {
  draft: 'bg-gray-50 text-gray-600 ring-gray-100',
  submitted: 'bg-blue-50 text-blue-700 ring-blue-100',
  in_review: 'bg-amber-50 text-amber-700 ring-amber-100',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  rejected: 'bg-red-50 text-red-700 ring-red-100',
  completed: 'bg-gray-100 text-gray-700 ring-gray-200',
  business_verified: 'bg-sky-50 text-sky-700 ring-sky-100',
  venue_verified: 'bg-cyan-50 text-cyan-700 ring-cyan-100',
  operations_assigned: 'bg-teal-50 text-teal-700 ring-teal-100',
  assigned: 'bg-teal-50 text-teal-700 ring-teal-100',
  in_progress: 'bg-orange-50 text-orange-700 ring-orange-100',
  closed: 'bg-gray-100 text-gray-700 ring-gray-200',
}

function weekdayLabel(date: dayjs.Dayjs) {
  return ['日', '一', '二', '三', '四', '五', '六'][date.day()]
}

function routeDate(value: unknown) {
  const dateText = Array.isArray(value) ? value[0] : value
  if (typeof dateText !== 'string') return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return null
  const date = dayjs(dateText)
  return date.isValid() && date.format('YYYY-MM-DD') === dateText ? dateText : null
}

function selectDate(date: dayjs.Dayjs) {
  selectedDate.value = date.format('YYYY-MM-DD')
}

function shiftWeek(days: number) {
  slideDirection.value = days > 0 ? 'right' : 'left'
  const selectedOffset = Math.max(
    -3,
    Math.min(3, dayjs(selectedDate.value).diff(dayjs(centerDate.value), 'day')),
  )
  const nextCenter = dayjs(centerDate.value).add(days, 'day')
  centerDate.value = nextCenter.format('YYYY-MM-DD')
  selectedDate.value = nextCenter.add(selectedOffset, 'day').format('YYYY-MM-DD')
}

function activityCount(date: dayjs.Dayjs) {
  return activityCounts.value?.[date.format('YYYY-MM-DD')] || 0
}

function toggleOrganization(organizationName: string) {
  if (selectedOrganizationNames.value.includes(organizationName)) {
    selectedOrganizationNames.value = selectedOrganizationNames.value.filter(name => name !== organizationName)
    return
  }

  selectedOrganizationNames.value = [...selectedOrganizationNames.value, organizationName]
}

function toggleAllOrganizations() {
  selectedOrganizationNames.value = allOrganizationsSelected.value ? [] : [...availableOrganizationNames.value]
}

function venueText(activity: AssignedActivity) {
  if (activity.venueName) return activity.venueName
  const names = getVenueNames(activity.venueIds || [])
  return names.length ? names.join('、') : '-'
}

function normalizeContactRows(entries?: PersonnelEntry[] | null) {
  return (entries ?? [])
    .map((entry) => ({
      name: entry?.name?.trim() ?? '',
      phone: entry?.phone?.trim() ?? '',
      responsibility: entry?.responsibility?.trim() ?? '',
    }))
    .filter((entry) => entry.name || entry.phone || entry.responsibility)
}

function operationPrimaryContactNameText(activity: AssignedActivity) {
  const names = normalizeContactRows(activity.businessContacts)
    .map(person => person.name)
    .filter(Boolean)

  if (names.length) return names.join('、')

  return activity.primaryContact?.name || '-'
}

function operationPrimaryContactPhoneText(activity: AssignedActivity) {
  const phones = normalizeContactRows(activity.businessContacts)
    .map(person => person.phone)
    .filter(Boolean)

  if (phones.length) return phones.join('、')

  return activity.primaryContact?.phone || '-'
}

function assignerText(activity: AssignedActivity) {
  const assignment = activity.assignments?.find((item) => item.assigner)
  return assignment?.assigner?.name ? `由 ${assignment.assigner.name} 指派` : ''
}

function activityStatusLabel(status?: string) {
  if (!status) return '狀態未定'
  return activityStatusLabels[status] ?? '狀態未定'
}

function activityStatusClass(status?: string) {
  if (!status) return 'bg-gray-50 text-gray-600 ring-gray-100'
  return activityStatusClasses[status] ?? 'bg-gray-50 text-gray-600 ring-gray-100'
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

function normalizedKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function findStringByKeys(source: unknown, keys: string[], seen = new Set<unknown>()): string {
  if (!source || typeof source !== 'object') return ''
  if (seen.has(source)) return ''
  seen.add(source)

  const normalizedKeys = new Set(keys.map(normalizedKey))
  const record = source as Record<string, unknown>

  for (const [key, value] of Object.entries(record)) {
    if (normalizedKeys.has(normalizedKey(key)) && typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }

  for (const value of Object.values(record)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        const matched = findStringByKeys(item, keys, seen)
        if (matched) return matched
      }
      continue
    }

    const matched = findStringByKeys(value, keys, seen)
    if (matched) return matched
  }

  return ''
}

function mailTemplateAccount(activity: AssignedActivity) {
  return findStringByKeys(activity, [
    'loginAccount',
    'login_account',
    'account',
    'accountEmail',
    'account_email',
    'applicantEmail',
    'applicant_email',
    'email',
  ])
}

function mailTemplatePassword(activity: AssignedActivity) {
  return findStringByKeys(activity, [
    'temporaryPassword',
    'temporary_password',
    'tempPassword',
    'temp_password',
    'initialPassword',
    'initial_password',
    'defaultPassword',
    'default_password',
    'generatedPassword',
    'generated_password',
    'plainPassword',
    'plain_password',
    'password',
  ])
}

function buildMailTemplate(activity: AssignedActivity, accountValue = mailTemplateAccount(activity), passwordValue = mailTemplatePassword(activity)) {
  const organizationName = activity.organizationName?.trim() || '活動單位'
  const account = accountValue.trim()
  const password = passwordValue.trim()
  const loginUrl = import.meta.client ? `${window.location.origin}/login` : '/login'

  return [
    `親愛的 ${organizationName} 您好：`,
    '',
    '為利後續活動資料填寫，以下提供您的系統登入資訊：',
    '',
    `帳號：${account}`,
    `密碼：${password}`,
    `登入網址：${loginUrl}`,
    '',
    '請於首次登入後先完成密碼變更，完成後即可進入系統填寫相關資料。',
    '若登入或填寫過程中有任何問題，請再與我們聯繫。',
    '',
    '感謝您的配合。',
    '松菸文創園區',
  ].join('\n')
}

function fallbackCopyText(text: string) {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  textarea.style.top = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

function openMailTemplateModal(activity: AssignedActivity) {
  if (import.meta.server) return

  mailTemplateModalActivity.value = activity
  mailTemplateAccountInput.value = mailTemplateAccount(activity)
  mailTemplatePasswordInput.value = mailTemplatePassword(activity)
  copiedTemplateActivityId.value = ''
}

function closeMailTemplateModal() {
  mailTemplateModalActivity.value = null
  mailTemplateAccountInput.value = ''
  mailTemplatePasswordInput.value = ''
}

async function copyMailTemplate() {
  if (import.meta.server || !mailTemplateModalActivity.value) return

  const template = mailTemplatePreview.value

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(template)
    } else {
      fallbackCopyText(template)
    }

    copiedTemplateActivityId.value = mailTemplateModalActivity.value.id
    notificationStore.add('success', '信件模板已複製', '可直接貼到 email 內文。', 2500)
    closeMailTemplateModal()
    window.setTimeout(() => {
      copiedTemplateActivityId.value = ''
    }, 2500)
  } catch (error: any) {
    notificationStore.add('error', '複製失敗', error?.message || '瀏覽器無法寫入剪貼簿，請稍後再試。')
  }
}

function formatDateTime(value?: string | null) {
  if (!value) return ''
  return dayjs(value).format('YYYY/MM/DD HH:mm')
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

function defaultMeetingTime() {
  const baseDate = dayjs(selectedDate.value)
  if (baseDate.isSame(dayjs(), 'day')) {
    return roundUpToTenMinutes(dayjs())
  }

  return baseDate.hour(9).minute(0).second(0).millisecond(0)
}

function meetingAtPayload() {
  if (!meetingDateInput.value) return null
  return `${meetingDateInput.value}T${meetingHourInput.value}:${meetingMinuteInput.value}`
}

function normalizeCoordinationMeetingPayload(payload: unknown, fallbackMeetingAt: string | null): CoordinationMeeting {
  const data = payload as any
  const meeting = data?.coordinationMeeting ?? data?.data?.coordinationMeeting ?? data?.data ?? data

  return {
    meetingAt: meeting?.meetingAt ?? fallbackMeetingAt,
    setAt: meeting?.setAt ?? data?.setAt ?? null,
    setBy: meeting?.setBy ?? data?.setBy ?? null,
  }
}

function openMeetingModal(activity: AssignedActivity) {
  meetingModalActivity.value = activity
  setMeetingInputParts(
    activity.coordinationMeeting?.meetingAt
      ? dayjs(activity.coordinationMeeting.meetingAt)
      : defaultMeetingTime(),
  )
  meetingError.value = ''
}

function closeMeetingModal(force = false) {
  if (meetingSaving.value && !force) return
  meetingModalActivity.value = null
  meetingDateInput.value = ''
  meetingHourInput.value = '09'
  meetingMinuteInput.value = '00'
  meetingError.value = ''
}

async function saveMeetingTime() {
  if (!meetingModalActivity.value) return

  meetingSaving.value = true
  meetingError.value = ''

  try {
    const activityId = meetingModalActivity.value.id
    const meetingAt = meetingAtPayload()
    const payload = await $fetch<unknown>(`/api/admin/operations/activities/${activityId}/coordination-meeting`, {
      method: 'POST',
      body: {
        meetingAt,
      },
    })
    const coordinationMeeting = normalizeCoordinationMeetingPayload(payload, meetingAt)

    const target = rawActivities.value?.find(activity => activity.id === activityId)
    if (target) {
      target.coordinationMeeting = coordinationMeeting
    }
    closeMeetingModal(true)
    refreshActivities()
  } catch (error: any) {
    meetingError.value = error?.data?.message || error?.message || '儲存協調會議時間失敗'
  } finally {
    meetingSaving.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <div class="flex flex-wrap items-center gap-3">
        <h1 class="text-2xl font-semibold text-gray-900">被指派活動</h1>
        <span class="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-700 ring-1 ring-teal-100">
          <LucideCalendarCheck class="h-4 w-4" />
          {{ currentAssignedActivityCount }}
        </span>
      </div>
      <p class="mt-1 text-sm text-gray-500">依日期查看自己被指派的活動資料</p>
    </div>

    <div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div class="grid grid-cols-[auto_1fr_auto] items-center gap-3">
        <button
          type="button"
          class="inline-flex h-10 w-10 items-center justify-center rounded-md border border-gray-200 text-gray-600 hover:border-teal-300 hover:text-teal-700"
          title="往前七天"
          @click="shiftWeek(-7)"
        >
          <LucideChevronLeft class="h-5 w-5" />
        </button>

        <div class="overflow-x-auto overflow-y-hidden">
          <Transition :name="slideDirection === 'right' ? 'week-slide-right' : 'week-slide-left'" mode="out-in">
            <div :key="centerDate" class="grid min-w-[28rem] grid-cols-7 gap-2">
              <button
                v-for="date in visibleDates"
                :key="date.format('YYYY-MM-DD')"
                type="button"
                class="relative min-h-16 rounded-md border px-2 py-2 text-center transition-colors"
                :class="[
                  selectedDate === date.format('YYYY-MM-DD')
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-teal-300',
                  date.format('YYYY-MM-DD') === today ? 'ring-1 ring-teal-200' : '',
                ]"
                @click="selectDate(date)"
              >
                <span
                  class="absolute right-1.5 top-1.5 min-w-5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-4"
                  :class="activityCount(date) > 0 ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-400'"
                >
                  {{ activityCount(date) }}
                </span>
                <span class="block text-xs">週{{ weekdayLabel(date) }}</span>
                <span class="mt-1 block text-sm font-semibold">{{ date.format('MM/DD') }}</span>
                <span v-if="date.format('YYYY-MM-DD') === today" class="mt-1 block text-[11px] text-teal-700">今天</span>
              </button>
            </div>
          </Transition>
        </div>

        <button
          type="button"
          class="inline-flex h-10 w-10 items-center justify-center rounded-md border border-gray-200 text-gray-600 hover:border-teal-300 hover:text-teal-700"
          title="往後七天"
          @click="shiftWeek(7)"
        >
          <LucideChevronRight class="h-5 w-5" />
        </button>
      </div>

      <fieldset class="mt-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <legend class="text-sm font-medium text-gray-700">活動單位</legend>
          <label
            v-if="availableOrganizationNames.length"
            class="flex w-fit cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
            :class="allOrganizationsSelected
              ? 'border-teal-500 bg-teal-50 text-teal-700'
              : 'border-gray-200 text-gray-600 hover:border-gray-300'"
          >
            <input
              type="checkbox"
              :checked="allOrganizationsSelected"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              @change="toggleAllOrganizations"
            >
            全選
          </label>
        </div>

        <div v-if="availableOrganizationNames.length === 0" class="rounded-lg border-2 border-dashed border-gray-200 py-6 text-center text-sm text-gray-500">
          當天沒有可篩選的活動單位
        </div>

        <div v-else class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <label
            v-for="option in availableOrganizationOptions"
            :key="option.name"
            class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
            :class="selectedOrganizationNames.includes(option.name)
              ? 'border-teal-500 bg-teal-50 text-teal-700'
              : 'border-gray-200 hover:border-gray-300'"
          >
            <input
              type="checkbox"
              :value="option.name"
              :checked="selectedOrganizationNames.includes(option.name)"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              @change="toggleOrganization(option.name)"
            >
            {{ option.label }}
          </label>
        </div>
      </fieldset>
    </div>

    <div class="flex items-center justify-between">
      <h2 class="text-lg font-semibold text-gray-900">{{ selectedDateTitle }} 被指派活動</h2>
      <span class="text-sm text-gray-500">共 {{ activities.length }} 件</span>
    </div>

    <p v-if="error" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      活動資料載入失敗
    </p>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="activities.length > 0" class="space-y-4">
      <div
        v-for="activity in activities"
        :key="activity.id"
        class="rounded-lg border border-gray-200 bg-white shadow-sm"
      >
        <div class="border-b border-gray-100 p-5">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="font-semibold text-gray-900">{{ activity.activityName || '未命名活動' }}</h3>
              </div>
              <p class="mt-1 text-sm text-gray-500">{{ activity.organizationName || '-' }}</p>
            </div>
            <div class="flex flex-col items-start gap-1 sm:items-end">
              <span class="inline-flex w-fit rounded-md bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600">
                #{{ activity.id }}
              </span>
              <span v-if="assignerText(activity)" class="text-xs text-gray-500">
                {{ assignerText(activity) }}
              </span>
              <div class="mt-2 flex flex-wrap justify-start gap-2 sm:justify-end">
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700"
                  @click="openMailTemplateModal(activity)"
                >
                  <LucideCheck v-if="copiedTemplateActivityId === activity.id" class="h-4 w-4 text-teal-600" />
                  <LucideMail v-else class="h-4 w-4" />
                  信件模板
                </button>
                <NuxtLink
                  :to="{ path: `/admin/operations/${activity.id}`, query: { date: selectedDate } }"
                  class="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  <LucideExternalLink class="h-4 w-4" />
                  查看詳情
                </NuxtLink>
              </div>
            </div>
          </div>
        </div>

        <div class="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span class="text-xs text-gray-400">活動日期</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.activityStartDate || '-' }} ~ {{ activity.activityEndDate || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">進場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.moveInStartDate || '-' }} ~ {{ activity.moveInEndDate || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">退場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.moveOutStartDate || '-' }} ~ {{ activity.moveOutEndDate || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">使用場地</span>
            <p class="text-sm font-medium text-gray-700">{{ venueText(activity) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">主要聯絡人</span>
            <p class="text-sm font-medium text-gray-700">{{ operationPrimaryContactNameText(activity) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">聯絡電話</span>
            <p class="text-sm font-medium text-gray-700">{{ operationPrimaryContactPhoneText(activity) }}</p>
          </div>
        </div>

        <div class="border-t border-gray-100 px-5 py-4">
          <div class="mb-3 flex items-center gap-2 text-sm font-medium text-gray-800">
            <LucidePaperclip class="h-4 w-4 text-teal-700" />
            附件
          </div>

          <div v-if="activity.attachments?.length" class="grid gap-2 lg:grid-cols-2">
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

          <p v-else class="text-sm text-gray-500">尚無附件</p>
        </div>

        <div class="border-t border-gray-100 px-5 py-4">
          <div class="mb-3 flex items-center gap-2 text-sm font-medium text-gray-800">
            <LucideSettings class="h-4 w-4 text-teal-700" />
            操作
          </div>

          <div class="flex w-full flex-col gap-3 rounded-md border border-gray-200 bg-gray-50 px-3 py-3 sm:flex-row sm:items-center sm:justify-between lg:max-w-xl">
            <div>
              <p class="text-sm font-medium text-gray-800">協調會議時間</p>
              <p class="mt-1 text-sm text-gray-600">
                <span v-if="activity.coordinationMeeting?.meetingAt">
                  {{ formatDateTime(activity.coordinationMeeting.meetingAt) }}
                  <span v-if="activity.coordinationMeeting.setBy?.name" class="text-xs text-gray-500">
                    · 由 {{ activity.coordinationMeeting.setBy.name }} 設定
                  </span>
                </span>
                <span v-else>尚未設定</span>
              </p>
            </div>

            <button
              type="button"
              class="inline-flex w-fit items-center gap-2 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
              @click="openMeetingModal(activity)"
            >
              <LucideCalendarClock class="h-4 w-4" />
              設定時間
            </button>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideCalendarX class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">該日期沒有被指派活動</p>
    </div>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="mailTemplateModalActivity"
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6"
          @click.self="closeMailTemplateModal"
        >
          <div class="modal-panel max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-lg bg-white shadow-2xl ring-1 ring-black/5">
            <div class="border-b border-gray-100 px-6 py-5">
              <div class="flex items-start justify-between gap-4">
                <div>
                  <div class="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700 ring-1 ring-teal-100">
                    <LucideMailCheck class="h-3.5 w-3.5" />
                    信件模板
                  </div>
                  <h2 class="mt-3 text-xl font-semibold text-gray-950">
                    {{ mailTemplateModalActivity.activityName || '未命名活動' }}
                  </h2>
                  <p class="mt-1 text-sm text-gray-500">
                    {{ mailTemplateModalActivity.organizationName || '活動單位' }}
                  </p>
                </div>
                <button
                  type="button"
                  class="rounded-md p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                  @click="closeMailTemplateModal"
                >
                  <LucideX class="h-5 w-5" />
                </button>
              </div>
            </div>

            <div class="grid gap-0 lg:grid-cols-[22rem_1fr]">
              <div class="border-b border-gray-100 bg-gray-50/80 px-6 py-5 lg:border-b-0 lg:border-r">
                <div class="space-y-4">
                  <div>
                    <label class="mb-1.5 block text-sm font-medium text-gray-700">帳號</label>
                    <div class="relative">
                      <LucideUserRound class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <input
                        v-model="mailTemplateAccountInput"
                        type="text"
                        class="w-full rounded-md border border-gray-300 bg-white py-2.5 pl-9 pr-3 text-sm text-gray-900 shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        placeholder="請輸入帳號"
                      >
                    </div>
                  </div>

                  <div>
                    <label class="mb-1.5 block text-sm font-medium text-gray-700">密碼</label>
                    <div class="relative">
                      <LucideKeyRound class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <input
                        v-model="mailTemplatePasswordInput"
                        type="text"
                        class="w-full rounded-md border border-gray-300 bg-white py-2.5 pl-9 pr-3 text-sm text-gray-900 shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        placeholder="請輸入密碼"
                      >
                    </div>
                  </div>

                  <div class="rounded-md border px-3 py-2.5 text-sm" :class="canCopyMailTemplate ? 'border-teal-100 bg-teal-50 text-teal-800' : 'border-amber-100 bg-amber-50 text-amber-800'">
                    <div class="flex items-start gap-2">
                      <LucideCheckCircle2 v-if="canCopyMailTemplate" class="mt-0.5 h-4 w-4 shrink-0" />
                      <LucideAlertCircle v-else class="mt-0.5 h-4 w-4 shrink-0" />
                      <p>{{ canCopyMailTemplate ? '帳號密碼已代入，可複製信件。' : '請補上帳號與密碼後再複製。' }}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div class="px-6 py-5">
                <div class="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
                  <div class="flex items-center justify-between border-b border-gray-100 bg-white px-4 py-3">
                    <div>
                      <p class="text-sm font-semibold text-gray-900">信件預覽</p>
                    </div>
                  </div>
                  <textarea
                    :value="mailTemplatePreview"
                    readonly
                    rows="12"
                    class="block w-full resize-none border-0 bg-slate-50 px-4 py-4 text-sm leading-7 text-gray-800 focus:outline-none focus:ring-0"
                  />
                </div>
              </div>
            </div>

            <div class="flex flex-col-reverse gap-2 border-t border-gray-100 px-6 py-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                class="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                @click="closeMailTemplateModal"
              >
                取消
              </button>
              <button
                type="button"
                class="inline-flex items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                :disabled="!canCopyMailTemplate"
                @click="copyMailTemplate"
              >
                <LucideCopy class="h-4 w-4" />
                複製信件內容
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="meetingModalActivity"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          @click.self="closeMeetingModal"
        >
        <div class="modal-panel w-full max-w-md rounded-lg bg-white shadow-xl">
          <div class="border-b border-gray-100 px-5 py-4">
            <div class="flex items-start justify-between gap-4">
              <div>
                <h2 class="text-lg font-semibold text-gray-900">設定協調會議時間</h2>
                <p class="mt-1 text-sm text-gray-500">{{ meetingModalActivity.activityName || '未命名活動' }}</p>
              </div>
              <button
                type="button"
                class="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                @click="closeMeetingModal"
              >
                <LucideX class="h-5 w-5" />
              </button>
            </div>
          </div>

          <div class="space-y-4 px-5 py-4">
            <div class="grid gap-3 sm:grid-cols-[1fr_6rem_6rem]">
              <div>
                <span class="mb-1 block text-sm font-medium text-gray-700">日期</span>
                <input
                  v-model="meetingDateInput"
                  type="date"
                  class="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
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

            <p v-if="meetingError" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {{ meetingError }}
            </p>
          </div>

          <div class="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-4">
            <button
              type="button"
              class="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              :disabled="meetingSaving"
              @click="closeMeetingModal"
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

<style scoped>
.week-slide-right-enter-active,
.week-slide-right-leave-active,
.week-slide-left-enter-active,
.week-slide-left-leave-active {
  transition: opacity 180ms ease, transform 220ms ease;
}

.week-slide-right-enter-from {
  opacity: 0;
  transform: translateX(24px);
}

.week-slide-right-leave-to {
  opacity: 0;
  transform: translateX(-24px);
}

.week-slide-left-enter-from {
  opacity: 0;
  transform: translateX(-24px);
}

.week-slide-left-leave-to {
  opacity: 0;
  transform: translateX(24px);
}
</style>
