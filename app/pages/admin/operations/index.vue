<script setup lang="ts">
import { getVenueNames } from '~~/shared/constants/venues'
import type { Role } from '~~/shared/constants/roles'
import { activityCaseProgressClass, activityCaseProgressLabel, type ActivityCaseProgress } from '~~/shared/utils/activity-case-progress'

definePageMeta({ layout: 'admin' })

interface StaffUser {
  id: string
  name: string
  account: string
  email?: string | null
  role: Role
}

interface ActivityAssignment {
  id: string
  assignee: StaffUser
  assigner?: StaffUser | null
  assignedAt?: string
}

interface AssignedActivity {
  id: string
  applicationStatus?: string
  activityName?: string
  organizationName?: string
  account?: string
  loginAccount?: string
  password?: string
  temporaryPassword?: string
  initialPassword?: string
  applicant?: {
    name?: string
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
  caseProgress?: ActivityCaseProgress
  assignments?: ActivityAssignment[]
}

interface PersonnelEntry {
  name?: string | null
  phone?: string | null
  responsibility?: string | null
}

interface EmailHistoryRecord {
  id: string
  sentAt: string
  person: {
    id: string | null
    name: string
  }
}

const selectedOrganizationNames = ref<string[]>([])
const copiedTemplateActivityId = ref('')
const mailTemplateModalActivity = ref<AssignedActivity | null>(null)
const mailTemplateAccountInput = ref('')
const mailTemplatePasswordInput = ref('')
const mailTemplateSaving = ref(false)
const mailTemplateError = ref('')
const emailHistoryModalActivity = ref<AssignedActivity | null>(null)
const emailHistoryRecords = ref<EmailHistoryRecord[]>([])
const emailHistoryLoading = ref(false)
const emailHistorySaving = ref(false)
const emailHistoryDeletingId = ref('')
const emailHistoryError = ref('')
const emailHistoryPendingDelete = ref<EmailHistoryRecord | null>(null)
const emailHistoryDeleteError = ref('')
const approvalPendingActivityId = ref('')
const notificationStore = useNotificationStore()
const { can } = usePermission()
const canApproveActivities = computed(() => can('approve', 'operations'))

const mailTemplatePreview = computed(() => {
  if (!mailTemplateModalActivity.value) return ''
  return buildMailTemplate(
    mailTemplateModalActivity.value,
    mailTemplateAccountInput.value,
    mailTemplatePasswordInput.value,
  )
})

const hasMailTemplateCredential = computed(() =>
  Boolean(mailTemplateAccountInput.value.trim() && mailTemplatePasswordInput.value.trim()),
)

const canCopyMailTemplate = computed(() => hasMailTemplateCredential.value && !mailTemplateSaving.value)

const { data: rawActivities, status, error, refresh: refreshActivities } = useFetch<AssignedActivity[]>('/api/admin/operations/assigned-activities', {
  default: () => [],
})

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

const currentAssignedActivityCount = computed(() => rawActivities.value.length)

watch(availableOrganizationNames, (organizationNames) => {
  selectedOrganizationNames.value = [...organizationNames]
}, { immediate: true })

const activityStatusLabels: Record<string, string> = {
  draft: '填寫中',
  submitted: '審核中',
  reviewing: '審核中',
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
  draft: 'bg-orange-50 text-orange-700 ring-orange-100',
  submitted: 'bg-amber-50 text-amber-700 ring-amber-100',
  reviewing: 'bg-amber-50 text-amber-700 ring-amber-100',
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

function activityCardClass(activity: AssignedActivity) {
  if (activity.applicationStatus === 'approved') {
    return 'border-emerald-400 bg-gradient-to-br from-emerald-50 via-emerald-100/70 to-teal-100/80 ring-1 ring-emerald-200'
  }
  if (['reviewing', 'submitted', 'in_review'].includes(activity.applicationStatus || '')) {
    return 'border-amber-300 bg-gradient-to-br from-amber-50 via-yellow-50/80 to-white ring-1 ring-amber-100'
  }
  if (activity.applicationStatus === 'draft') {
    return 'border-sky-300 bg-gradient-to-br from-sky-50 via-blue-50/70 to-white ring-1 ring-sky-100'
  }

  return ''
}

async function toggleActivityApproval(activity: AssignedActivity) {
  if (approvalPendingActivityId.value) return

  const approved = activity.applicationStatus !== 'approved'
  approvalPendingActivityId.value = activity.id

  try {
    await $fetch(`/api/admin/operations/activities/${activity.id}/approval`, {
      method: 'POST',
      body: { approved },
    })
    await refreshActivities()
    notificationStore.add(
      'success',
      approved ? '案件已核准' : '案件已返回審核中',
      approved ? '此申請案的狀態已更新為已核准。' : '此申請案的狀態已更新為審核中。',
      2500,
    )
  } catch (approvalError: any) {
    notificationStore.add(
      'error',
      '狀態更新失敗',
      approvalError?.data?.message || approvalError?.message || '請稍後再試。',
    )
  } finally {
    approvalPendingActivityId.value = ''
  }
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
    '活動單位無需自行變更密碼，後續請使用維運人員提供的最新帳號密碼登入。',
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
  mailTemplateError.value = ''
  copiedTemplateActivityId.value = ''
}

function closeMailTemplateModal(force = false) {
  if (mailTemplateSaving.value && !force) return

  mailTemplateModalActivity.value = null
  mailTemplateAccountInput.value = ''
  mailTemplatePasswordInput.value = ''
  mailTemplateError.value = ''
}

function formatEmailHistoryDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value || '-'

  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).format(date)
}

function formatEmailHistoryClock(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'

  return new Intl.DateTimeFormat('zh-TW', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(date)
}

async function loadEmailHistory(activityId: string) {
  emailHistoryLoading.value = true
  emailHistoryError.value = ''

  try {
    emailHistoryRecords.value = await $fetch<EmailHistoryRecord[]>(
      `/api/admin/operations/activities/${activityId}/email-history`,
    )
  } catch (error: any) {
    emailHistoryError.value = error?.data?.message || error?.message || '信件歷程載入失敗，請稍後再試。'
  } finally {
    emailHistoryLoading.value = false
  }
}

async function openEmailHistoryModal(activity: AssignedActivity) {
  if (import.meta.server) return

  emailHistoryModalActivity.value = activity
  emailHistoryRecords.value = []
  emailHistoryError.value = ''
  await loadEmailHistory(activity.id)
}

function closeEmailHistoryModal() {
  if (emailHistorySaving.value || emailHistoryDeletingId.value) return

  emailHistoryModalActivity.value = null
  emailHistoryRecords.value = []
  emailHistoryError.value = ''
  emailHistoryPendingDelete.value = null
  emailHistoryDeleteError.value = ''
}

async function recordEmailSent() {
  const activity = emailHistoryModalActivity.value
  if (!activity || emailHistorySaving.value) return

  emailHistorySaving.value = true
  emailHistoryError.value = ''

  try {
    const record = await $fetch<EmailHistoryRecord>(
      `/api/admin/operations/activities/${activity.id}/email-history`,
      { method: 'POST' },
    )
    emailHistoryRecords.value = [record, ...emailHistoryRecords.value]
    notificationStore.add('success', '已新增信件歷程', '已記錄發送人員與時間。', 2500)
  } catch (error: any) {
    emailHistoryError.value = error?.data?.message || error?.message || '新增信件歷程失敗，請稍後再試。'
    notificationStore.add('error', '新增失敗', emailHistoryError.value)
  } finally {
    emailHistorySaving.value = false
  }
}

function requestDeleteEmailHistory(record: EmailHistoryRecord) {
  if (emailHistoryDeletingId.value || emailHistorySaving.value) return

  emailHistoryPendingDelete.value = record
  emailHistoryDeleteError.value = ''
}

function cancelDeleteEmailHistory() {
  if (emailHistoryDeletingId.value) return

  emailHistoryPendingDelete.value = null
  emailHistoryDeleteError.value = ''
}

async function confirmDeleteEmailHistory() {
  const activity = emailHistoryModalActivity.value
  const record = emailHistoryPendingDelete.value
  if (!activity || !record || emailHistoryDeletingId.value || import.meta.server) return

  emailHistoryDeletingId.value = record.id
  emailHistoryDeleteError.value = ''

  try {
    await $fetch(`/api/admin/operations/activities/${activity.id}/email-history/${record.id}`, {
      method: 'DELETE',
    })
    emailHistoryRecords.value = emailHistoryRecords.value.filter(item => item.id !== record.id)
    emailHistoryPendingDelete.value = null
    notificationStore.add('success', '信件歷程已刪除', '這筆發送紀錄已移除。', 2500)
  } catch (error: any) {
    emailHistoryDeleteError.value = error?.data?.message || error?.message || '刪除信件歷程失敗，請稍後再試。'
    notificationStore.add('error', '刪除失敗', emailHistoryDeleteError.value)
  } finally {
    emailHistoryDeletingId.value = ''
  }
}

async function copyMailTemplate() {
  if (import.meta.server || !mailTemplateModalActivity.value || mailTemplateSaving.value) return

  const account = mailTemplateAccountInput.value.trim()
  const password = mailTemplatePasswordInput.value.trim()

  if (!account || !password) {
    mailTemplateError.value = '請輸入活動單位帳號與密碼。'
    return
  }

  const activity = mailTemplateModalActivity.value
  const template = buildMailTemplate(activity, account, password)

  mailTemplateSaving.value = true
  mailTemplateError.value = ''

  try {
    await $fetch(`/api/admin/venue-ops/activities/${activity.id}/applicant-password`, {
      method: 'POST',
      body: {
        account,
        password,
      },
    })

    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(template)
    } else {
      fallbackCopyText(template)
    }

    mailTemplatePasswordInput.value = password
    copiedTemplateActivityId.value = activity.id
    await refreshActivities()
    notificationStore.add('success', '信件模板已複製', '活動單位帳號密碼已同步更新，可直接貼到 email 內文。', 2500)
    closeMailTemplateModal(true)
    window.setTimeout(() => {
      copiedTemplateActivityId.value = ''
    }, 2500)
  } catch (error: any) {
    mailTemplateError.value = error?.data?.message || error?.message || '同步帳密或複製模板失敗，請稍後再試。'
    notificationStore.add('error', '同步失敗', mailTemplateError.value)
  } finally {
    mailTemplateSaving.value = false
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
      <p class="mt-1 text-sm text-gray-500">查看自己所有被指派的活動資料</p>
    </div>

    <div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <fieldset class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <legend class="text-sm font-medium text-gray-700">所有活動</legend>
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
          目前沒有可篩選的活動單位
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
      <h2 class="text-lg font-semibold text-gray-900">所有被指派活動</h2>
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
        :class="activityCardClass(activity)"
      >
        <div class="border-b border-gray-100 p-5">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="font-semibold text-gray-900">{{ activity.activityName || '未命名活動' }}</h3>
                <span
                  class="inline-flex w-fit rounded-md px-2.5 py-1 text-xs font-semibold ring-1"
                  :class="activityCaseProgressClass(activity.caseProgress)"
                  :title="activity.caseProgress?.description"
                >
                  {{ activityCaseProgressLabel(activity.caseProgress) }}
                </span>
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
                  v-if="canApproveActivities"
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  :class="activity.applicationStatus === 'approved'
                    ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'"
                  :disabled="approvalPendingActivityId !== '' || (!activity.caseProgress?.applicantSubmitted && activity.applicationStatus !== 'approved')"
                  @click="toggleActivityApproval(activity)"
                >
                  <LucideLoader2 v-if="approvalPendingActivityId === activity.id" class="h-4 w-4 animate-spin" />
                  <LucideUndo2 v-else-if="activity.applicationStatus === 'approved'" class="h-4 w-4" />
                  <LucideBadgeCheck v-else class="h-4 w-4" />
                  {{ activity.applicationStatus === 'approved' ? '返回審核中' : '核准完畢' }}
                </button>
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700"
                  @click="openEmailHistoryModal(activity)"
                >
                  <LucideHistory class="h-4 w-4" />
                  信件歷程
                </button>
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
                  :to="`/admin/operations/${activity.id}`"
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

      </div>
    </div>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideCalendarX class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">目前沒有符合篩選條件的被指派活動</p>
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

                  <div class="rounded-md border px-3 py-2.5 text-sm" :class="hasMailTemplateCredential ? 'border-teal-100 bg-teal-50 text-teal-800' : 'border-amber-100 bg-amber-50 text-amber-800'">
                    <div class="flex items-start gap-2">
                      <LucideCheckCircle2 v-if="hasMailTemplateCredential" class="mt-0.5 h-4 w-4 shrink-0" />
                      <LucideAlertCircle v-else class="mt-0.5 h-4 w-4 shrink-0" />
                      <p>{{ hasMailTemplateCredential ? '帳號密碼已填寫，複製前會同步更新活動單位帳密。' : '請補上帳號與密碼後再複製。' }}</p>
                    </div>
                  </div>

                  <p v-if="mailTemplateError" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {{ mailTemplateError }}
                  </p>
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
                :disabled="mailTemplateSaving"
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
                <LucideLoader2 v-if="mailTemplateSaving" class="h-4 w-4 animate-spin" />
                <LucideCopy v-else class="h-4 w-4" />
                {{ mailTemplateSaving ? '同步中' : '同步帳密並複製模板' }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="emailHistoryModalActivity"
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6"
          @click.self="closeEmailHistoryModal"
        >
          <div class="modal-panel flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg bg-white shadow-2xl ring-1 ring-black/5">
            <div class="border-b border-gray-100 px-5 py-3.5 sm:px-6">
              <div class="flex items-start justify-between gap-4">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <div class="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-700 ring-1 ring-teal-100">
                      <LucideHistory class="h-3.5 w-3.5" />
                      信件歷程
                    </div>
                    <h2 class="text-base font-semibold text-gray-950">
                      {{ emailHistoryModalActivity.activityName || '未命名活動' }}
                    </h2>
                  </div>
                  <p class="mt-1 text-xs text-gray-500">
                    {{ emailHistoryModalActivity.organizationName || '活動單位' }}
                  </p>
                </div>
                <div class="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    class="inline-flex items-center justify-center gap-1.5 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                    :disabled="emailHistorySaving || emailHistoryLoading"
                    @click="recordEmailSent"
                  >
                    <LucideLoader2 v-if="emailHistorySaving" class="h-4 w-4 animate-spin" />
                    <LucidePlus v-else class="h-4 w-4" />
                    <span class="hidden sm:inline">{{ emailHistorySaving ? '記錄中' : '記錄已發送' }}</span>
                    <span class="sm:hidden">{{ emailHistorySaving ? '記錄中' : '記錄' }}</span>
                  </button>
                  <button
                    type="button"
                    class="rounded-md p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
                    :disabled="emailHistorySaving || Boolean(emailHistoryDeletingId)"
                    aria-label="關閉信件歷程"
                    @click="closeEmailHistoryModal"
                  >
                    <LucideX class="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>

            <div class="max-h-[48vh] overflow-y-auto px-5 py-2.5 sm:px-6">
              <p v-if="emailHistoryError" class="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {{ emailHistoryError }}
              </p>
              <p v-if="emailHistoryDeleteError" class="mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {{ emailHistoryDeleteError }}
              </p>

              <div v-if="emailHistoryLoading" class="flex min-h-24 items-center justify-center">
                <LucideLoader2 class="h-7 w-7 animate-spin text-teal-700" />
              </div>

              <div
                v-else-if="emailHistoryRecords.length === 0"
                class="flex min-h-24 flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-200 px-5 py-4 text-center"
              >
                <LucideMailX class="h-7 w-7 text-gray-300" />
                <p class="mt-2 text-sm font-medium text-gray-700">目前沒有信件歷程</p>
                <p class="mt-1 text-xs text-gray-500">信件發送後，可按上方按鈕新增一筆紀錄。</p>
              </div>

              <ul v-else>
                <li
                  v-for="(record, index) in emailHistoryRecords"
                  :key="record.id"
                  class="flex min-h-14 gap-2"
                >
                  <div class="relative w-4 shrink-0">
                    <span
                      v-if="index > 0"
                      class="absolute bottom-1/2 left-1/2 top-0 w-px -translate-x-1/2 bg-teal-200"
                    />
                    <span
                      v-if="index < emailHistoryRecords.length - 1"
                      class="absolute bottom-0 left-1/2 top-1/2 w-px -translate-x-1/2 bg-teal-200"
                    />
                    <span class="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-teal-600 shadow-[0_0_0_2px_rgb(204_251_241)]" />
                  </div>
                  <div
                    class="flex min-w-0 flex-1 items-center gap-3 border-b border-gray-100 py-2"
                    :class="{ 'border-b-0': index === emailHistoryRecords.length - 1 }"
                  >
                    <div class="w-28 shrink-0">
                      <p class="text-[11px] font-medium leading-4 text-gray-500">{{ formatEmailHistoryDate(record.sentAt) }}</p>
                      <p class="text-lg font-bold leading-6 tabular-nums tracking-tight text-gray-950">
                        {{ formatEmailHistoryClock(record.sentAt) }}
                      </p>
                    </div>
                    <div
                      v-if="emailHistoryPendingDelete?.id === record.id"
                      class="flex min-w-0 flex-1 items-center justify-end gap-1.5"
                    >
                      <span class="hidden text-xs font-medium text-red-600 md:inline">確認刪除？</span>
                      <button
                        type="button"
                        class="rounded-md px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
                        :disabled="Boolean(emailHistoryDeletingId)"
                        @click="cancelDeleteEmailHistory"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        class="inline-flex items-center justify-center gap-1 rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                        :disabled="Boolean(emailHistoryDeletingId)"
                        @click="confirmDeleteEmailHistory"
                      >
                        <LucideLoader2 v-if="emailHistoryDeletingId === record.id" class="h-3.5 w-3.5 animate-spin" />
                        {{ emailHistoryDeletingId === record.id ? '刪除中' : '刪除' }}
                      </button>
                    </div>
                    <template v-else>
                      <div class="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-gray-600">
                        <LucideUserRound class="h-4 w-4 shrink-0 text-teal-600" />
                        <span class="truncate">{{ record.person.name }}</span>
                      </div>
                      <button
                        type="button"
                        class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                        :disabled="Boolean(emailHistoryDeletingId) || emailHistorySaving"
                        :aria-label="`刪除 ${record.person.name} 的信件歷程`"
                        @click="requestDeleteEmailHistory(record)"
                      >
                        <LucideTrash2 class="h-4 w-4" />
                      </button>
                    </template>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

  </div>
</template>
