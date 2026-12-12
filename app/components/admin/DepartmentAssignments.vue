<script setup lang="ts">
import ActivityUnitsPagination from '~/components/admin/ActivityUnitsPagination.vue'
import ActivityStatusBadge from '~/components/admin/ActivityStatusBadge.vue'
import { inlineApiErrorMessage } from '~/utils/apiError'
import { parkClosureDateSuffix } from '~/utils/activityDateRange'
import {
  DEPARTMENT_LABELS,
  ROLE_LABELS,
  type DepartmentKey,
  type Role,
} from '~~/shared/constants/roles'
import type { ApplicationStatus } from '~~/shared/types'

const props = defineProps<{ department: DepartmentKey }>()
const notificationStore = useNotificationStore()

interface StaffUser {
  id: string
  name: string
  account: string
  email?: string | null
  role: Role
  roles?: Role[]
  isActive?: boolean
}

interface ActivityAssignment {
  assignee: StaffUser
  assignedAt?: string
}

interface AssignmentItem {
  id: string
  activityName?: string
  organizationName?: string
  applicant?: {
    account: string
    passwordConfigured?: boolean
  } | null
  moveInStartDate?: string | null
  moveInEndDate?: string | null
  activityStartDate?: string | null
  activityEndDate?: string | null
  moveOutStartDate?: string | null
  moveOutEndDate?: string | null
  applicationStatus: ApplicationStatus
  assignment?: ActivityAssignment | null
  assignments?: ActivityAssignment[]
}

interface AssignmentStatistic {
  id: string
  name: string
  count: number
  unassigned?: boolean
}

const { data: staff } = useFetch<StaffUser[]>('/api/admin/staff', {
  query: computed(() => ({ department: props.department, includeAdmins: true })),
})

const { data: assignments, status, refresh } = useFetch<AssignmentItem[]>('/api/admin/assignments', {
  query: computed(() => ({ department: props.department })),
})

const today = new Date()
const currentYear = today.getFullYear()
const currentMonth = today.getMonth() + 1
const filterMode = ref<'all' | 'unassigned' | 'assignees'>('all')
const selectedAssigneeIds = ref<string[]>([])
const keyword = ref('')
const page = ref(1)
const pageSize = 10
const statisticsModal = ref<'month' | 'year' | null>(null)
const selectedYear = ref(currentYear)
const activeAssignment = ref<AssignmentItem | null>(null)
const modalAssigneeId = ref('')
const staffSearch = ref('')
const savingId = ref<string | null>(null)
const errorMessage = ref('')
const modalPanel = ref<HTMLElement | null>(null)
const credentialUnlockItem = ref<AssignmentItem | null>(null)
const personnelPassword = ref('')
const credentialUnlockingId = ref<string | null>(null)
const credentialErrorMessage = ref('')
const credentialPasswordInput = ref<HTMLInputElement | null>(null)
const revealedApplicantPasswords = reactive<Record<string, string>>({})
const copiedCredentialKey = ref('')

const operationsStaff = computed(() => (staff.value || []).filter((person) => {
  const roles = person.roles?.length ? person.roles : [person.role]
  return roles.some(role => role === 'operations_manager' || role === 'operations_staff')
}))

const unassignedCount = computed(() =>
  (assignments.value || []).filter(item => assignmentPeople(item).length === 0).length,
)

const visibleAssignments = computed(() => {
  const items = assignments.value || []

  if (filterMode.value === 'unassigned') {
    return items.filter(item => assignmentPeople(item).length === 0)
  }

  if (filterMode.value === 'assignees') {
    const selected = new Set(selectedAssigneeIds.value)
    return items.filter(item => assignmentPeople(item).some(person => selected.has(person.id)))
  }

  return items
})

const searchQuery = computed(() => keyword.value.trim().toLowerCase())
const matchingAssignments = computed(() => {
  const query = searchQuery.value
  if (!query) return visibleAssignments.value

  return visibleAssignments.value.filter(item =>
    [item.activityName, item.organizationName, `#${item.id}`]
      .some(value => value?.toLowerCase().includes(query)),
  )
})

const totalPages = computed(() => Math.max(1, Math.ceil(matchingAssignments.value.length / pageSize)))
const pagedAssignments = computed(() => {
  const start = (page.value - 1) * pageSize
  return matchingAssignments.value.slice(start, start + pageSize)
})

watch([keyword, filterMode, selectedAssigneeIds], () => { page.value = 1 }, { flush: 'sync' })
watch(totalPages, count => { page.value = Math.min(page.value, count) })

const availableYears = computed(() => {
  const years = new Set<number>([currentYear])

  for (const item of assignments.value || []) {
    for (const date of [item.activityStartDate, item.activityEndDate]) {
      const year = Number(date?.slice(0, 4))
      if (Number.isInteger(year) && year >= 1900 && year <= 2200) years.add(year)
    }
  }

  const minYear = Math.min(...years)
  const maxYear = Math.max(...years)
  for (let year = minYear; year <= maxYear; year++) years.add(year)

  return [...years].sort((a, b) => b - a)
})

const monthlyStatistics = computed(() => statisticsForPeriod(currentYear, currentMonth))
const yearlyStatistics = computed(() => statisticsForPeriod(selectedYear.value))
const activeStatistics = computed(() =>
  statisticsModal.value === 'month' ? monthlyStatistics.value : yearlyStatistics.value,
)
const statisticsTitle = computed(() => statisticsModal.value === 'month'
  ? `${currentYear} 年 ${currentMonth} 月案件統計`
  : `${selectedYear.value} 年案件統計`,
)
const maxStatisticCount = computed(() => Math.max(1, ...activeStatistics.value.rows.map(row => row.count)))

const filteredStaff = computed(() => {
  const keyword = staffSearch.value.trim().toLocaleLowerCase()
  if (!keyword) return staff.value || []

  return (staff.value || []).filter(person =>
    [person.name, person.account, person.email, ROLE_LABELS[person.role]]
      .some(value => value?.toLocaleLowerCase().includes(keyword)),
  )
})

function assignmentPeople(item: AssignmentItem) {
  const people = item.assignments?.map(assignment => assignment.assignee)
    ?? (item.assignment?.assignee ? [item.assignment.assignee] : [])

  return people.filter((person, index, list) =>
    person && list.findIndex(candidate => candidate.id === person.id) === index,
  )
}

function statisticsForPeriod(year: number, month?: number) {
  const rangeStart = month
    ? `${year}-${String(month).padStart(2, '0')}-01`
    : `${year}-01-01`
  const rangeEnd = month
    ? `${year}-${String(month).padStart(2, '0')}-${new Date(year, month, 0).getDate()}`
    : `${year}-12-31`
  const periodItems = (assignments.value || []).filter((item) => {
    const startDate = item.activityStartDate || item.activityEndDate
    const endDate = item.activityEndDate || item.activityStartDate
    return !!startDate && !!endDate && startDate <= rangeEnd && endDate >= rangeStart
  })
  const counts = new Map<string, AssignmentStatistic>()
  let unassigned = 0

  for (const item of periodItems) {
    const people = assignmentPeople(item)
    if (people.length === 0) {
      unassigned++
      continue
    }

    for (const person of people) {
      const existing = counts.get(person.id)
      counts.set(person.id, {
        id: person.id,
        name: person.name,
        count: (existing?.count || 0) + 1,
      })
    }
  }

  const rows = [...counts.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-Hant'))
  rows.push({ id: 'unassigned', name: '未指派活動', count: unassigned, unassigned: true })

  return { total: periodItems.length, rows }
}

function setFilterMode(mode: 'all' | 'unassigned' | 'assignees') {
  filterMode.value = mode
}

function openStatisticsModal(type: 'month' | 'year') {
  statisticsModal.value = type
}

function closeStatisticsModal() {
  statisticsModal.value = null
}

const modalAssignmentChanged = computed(() => {
  if (!activeAssignment.value) return false
  return modalAssigneeId.value !== (assignedPerson(activeAssignment.value)?.id || '')
})

const isRemovingAssignment = computed(() =>
  !!activeAssignment.value
  && !!assignedPerson(activeAssignment.value)
  && modalAssigneeId.value === '',
)

function formatDateRange(start?: string | null, end?: string | null) {
  if (!start && !end) return '-'
  return `${start || '-'} ～ ${end || '-'}${parkClosureDateSuffix(start, end)}`
}

function assignmentDateItems(item: AssignmentItem) {
  return [
    { label: '進場日期', value: formatDateRange(item.moveInStartDate, item.moveInEndDate) },
    { label: '活動日期', value: formatDateRange(item.activityStartDate, item.activityEndDate) },
    { label: '撤場日期', value: formatDateRange(item.moveOutStartDate, item.moveOutEndDate) },
  ]
}

function assignedPerson(item: AssignmentItem) {
  return assignmentPeople(item)[0] ?? null
}

function openAssignmentModal(item: AssignmentItem) {
  activeAssignment.value = item
  modalAssigneeId.value = assignedPerson(item)?.id || ''
  staffSearch.value = ''
  errorMessage.value = ''

  nextTick(() => modalPanel.value?.focus())
}

function closeAssignmentModal(force = false) {
  if (savingId.value && !force) return

  activeAssignment.value = null
  modalAssigneeId.value = ''
  staffSearch.value = ''
  errorMessage.value = ''
}

function personInitial(person: StaffUser) {
  return person.name.trim().charAt(0) || '?'
}

function prepareUnassign() {
  if (!activeAssignment.value || !assignedPerson(activeAssignment.value)) return

  modalAssigneeId.value = ''
  errorMessage.value = ''
}

function keepCurrentAssignment() {
  if (!activeAssignment.value) return

  modalAssigneeId.value = assignedPerson(activeAssignment.value)?.id || ''
}

function openCredentialUnlockModal(item: AssignmentItem) {
  credentialUnlockItem.value = item
  personnelPassword.value = ''
  credentialErrorMessage.value = ''

  nextTick(() => credentialPasswordInput.value?.focus())
}

function closeCredentialUnlockModal(force = false) {
  if (credentialUnlockingId.value && !force) return

  credentialUnlockItem.value = null
  personnelPassword.value = ''
  credentialErrorMessage.value = ''
}

function hideApplicantPassword(applicationId: string) {
  delete revealedApplicantPasswords[applicationId]
}

function fallbackCopyCredential(text: string) {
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

async function copyApplicantCredential(item: AssignmentItem, field: 'account' | 'password') {
  if (import.meta.server) return

  const value = field === 'account'
    ? item.applicant?.account
    : revealedApplicantPasswords[item.id]
  if (!value) return

  const key = `${item.id}:${field}`
  const label = field === 'account' ? '帳號' : '密碼'

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
    } else {
      fallbackCopyCredential(value)
    }

    copiedCredentialKey.value = key
    notificationStore.add('success', `${label}已複製`, `活動單位${label}已複製到剪貼簿。`, 2000)
    window.setTimeout(() => {
      if (copiedCredentialKey.value === key) copiedCredentialKey.value = ''
    }, 2000)
  } catch {
    notificationStore.add('error', '複製失敗', `無法複製活動單位${label}，請稍後再試。`)
  }
}

async function unlockApplicantCredentials() {
  const item = credentialUnlockItem.value
  if (!item || !personnelPassword.value) return

  credentialUnlockingId.value = item.id
  credentialErrorMessage.value = ''

  try {
    const response = await $fetch<{ credentials: { account: string, password: string } }>(
      `/api/admin/assignments/${item.id}/applicant-credentials`,
      {
        method: 'POST',
        body: { password: personnelPassword.value },
      },
    )

    revealedApplicantPasswords[item.id] = response.credentials.password
    closeCredentialUnlockModal(true)
  } catch (error: any) {
    credentialErrorMessage.value = inlineApiErrorMessage(error, '密碼解鎖失敗')
  } finally {
    credentialUnlockingId.value = null
  }
}

async function saveAssignment() {
  const item = activeAssignment.value
  if (!item || !modalAssignmentChanged.value) return

  savingId.value = item.id
  errorMessage.value = ''

  try {
    const assigneeId = modalAssigneeId.value

    await $fetch('/api/admin/assignments', {
      method: 'POST',
      body: {
        department: props.department,
        applicationId: item.id,
        assigneeId,
        assigneeIds: assigneeId ? [assigneeId] : [],
      },
    })
    await refresh()
    closeAssignmentModal(true)
  } catch (error: any) {
    errorMessage.value = inlineApiErrorMessage(error, '指派失敗')
  } finally {
    savingId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold text-gray-900">活動單位指派</h1>
      <p class="mt-1 text-sm text-gray-500">查看活動目前的負責人員，並透過指派視窗進行調整。</p>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <button
        type="button"
        class="group flex items-center justify-between rounded-xl border border-gray-200 bg-white p-5 text-left shadow-sm transition hover:border-teal-300 hover:shadow-md"
        @click="openStatisticsModal('month')"
      >
        <span class="flex items-center gap-4">
          <span class="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <LucideCalendarDays class="h-5 w-5" />
          </span>
          <span>
            <span class="block text-sm font-medium text-gray-500">本月案件數量</span>
            <span class="mt-1 block text-2xl font-semibold text-gray-900">
              {{ monthlyStatistics.total }} <span class="text-sm font-normal text-gray-500">件</span>
            </span>
          </span>
        </span>
        <LucideChevronRight class="h-5 w-5 text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-teal-600" />
      </button>

      <button
        type="button"
        class="group flex items-center justify-between rounded-xl border border-gray-200 bg-white p-5 text-left shadow-sm transition hover:border-teal-300 hover:shadow-md"
        @click="openStatisticsModal('year')"
      >
        <span class="flex items-center gap-4">
          <span class="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
            <LucideChartNoAxesColumnIncreasing class="h-5 w-5" />
          </span>
          <span>
            <span class="block text-sm font-medium text-gray-500">{{ selectedYear }} 年案件數量</span>
            <span class="mt-1 block text-2xl font-semibold text-gray-900">
              {{ yearlyStatistics.total }} <span class="text-sm font-normal text-gray-500">件</span>
            </span>
          </span>
        </span>
        <LucideChevronRight class="h-5 w-5 text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-teal-600" />
      </button>
    </div>

    <section class="@container rounded-xl border border-gray-200 bg-white p-3 shadow-sm sm:px-4" aria-labelledby="assignment-filter-title">
      <div class="flex flex-col gap-3 @2xl:flex-row @2xl:items-center">
        <div class="flex min-w-0 flex-1 flex-col gap-2 @md:flex-row @md:items-center @md:gap-3">
          <h2 id="assignment-filter-title" class="shrink-0 text-sm font-semibold text-gray-900">案件篩選</h2>
          <div class="relative min-w-0 flex-1 @2xl:max-w-sm">
            <LucideSearch class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
            <input
              v-model="keyword"
              type="search"
              aria-label="搜尋活動名稱、活動單位或案件編號"
              placeholder="搜尋活動名稱、活動單位或案件編號"
              class="h-10 w-full rounded-lg border border-gray-200 bg-gray-50/70 pl-9 pr-3 text-sm text-gray-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
          </div>
        </div>
        <div class="grid shrink-0 grid-cols-3 gap-1 rounded-lg bg-gray-100 p-1 @md:w-fit">
          <button
            type="button"
            class="min-h-8 rounded-md px-1 text-xs font-medium tabular-nums transition @xs:px-3 @xs:text-sm"
            :class="filterMode === 'all' ? 'bg-white text-teal-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'"
            :aria-pressed="filterMode === 'all'"
            @click="setFilterMode('all')"
          >
            全部（{{ assignments?.length || 0 }}）
          </button>
          <button
            type="button"
            class="min-h-8 rounded-md px-1 text-xs font-medium tabular-nums transition @xs:px-3 @xs:text-sm"
            :class="filterMode === 'unassigned' ? 'bg-white text-amber-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'"
            :aria-pressed="filterMode === 'unassigned'"
            @click="setFilterMode('unassigned')"
          >
            未指派（{{ unassignedCount }}）
          </button>
          <button
            type="button"
            class="min-h-8 rounded-md px-1 text-xs font-medium transition @xs:px-3 @xs:text-sm"
            :class="filterMode === 'assignees' ? 'bg-white text-teal-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'"
            :aria-pressed="filterMode === 'assignees'"
            @click="setFilterMode('assignees')"
          >
            指定人員
          </button>
        </div>
      </div>

      <div v-if="filterMode === 'assignees'" class="mt-4 border-t border-gray-100 pt-4">
        <div class="mb-3 flex items-center justify-between gap-3">
          <p class="text-xs font-medium text-gray-500">選擇維運人員或維運管理人員（可複選）</p>
          <button
            v-if="selectedAssigneeIds.length"
            type="button"
            class="text-xs font-medium text-teal-700 hover:text-teal-800"
            @click="selectedAssigneeIds = []"
          >
            清除選擇
          </button>
        </div>
        <div class="flex flex-wrap gap-2">
          <label
            v-for="person in operationsStaff"
            :key="person.id"
            class="inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-sm transition"
            :class="selectedAssigneeIds.includes(person.id)
              ? 'border-teal-300 bg-teal-50 text-teal-800'
              : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'"
          >
            <input v-model="selectedAssigneeIds" type="checkbox" :value="person.id" class="sr-only">
            <LucideCheck v-if="selectedAssigneeIds.includes(person.id)" class="h-3.5 w-3.5" />
            <span>{{ person.name }}</span>
            <span class="text-xs opacity-70">{{ ROLE_LABELS[person.role] }}</span>
          </label>
          <p v-if="operationsStaff.length === 0" class="text-sm text-gray-500">目前沒有可篩選的維運人員。</p>
        </div>
        <p v-if="selectedAssigneeIds.length === 0" class="mt-3 text-xs text-amber-700">請至少選擇一位人員。</p>
      </div>
    </section>

    <div class="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <table class="w-full table-fixed divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="w-[23%] px-2 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 sm:px-4 xl:w-[21%]">活動</th>
            <th class="w-[18%] px-2 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 sm:px-4">單位</th>
            <th class="hidden w-1/4 px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 xl:table-cell">日期</th>
            <th class="w-[19%] px-2 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 sm:px-4 xl:w-[16%]">目前指派</th>
            <th class="w-[112px] px-2 py-3 text-center text-xs font-medium uppercase tracking-wide text-gray-500 sm:w-[128px] sm:px-4 xl:w-[220px] xl:text-right">操作</th>
          </tr>
        </thead>
        <tbody v-if="status === 'pending'">
          <tr>
            <td colspan="5" class="px-4 py-8 text-center text-sm text-gray-500">
              <span class="inline-flex items-center gap-2">
                <LucideLoader2 class="h-4 w-4 animate-spin" />
                載入中
              </span>
            </td>
          </tr>
        </tbody>
        <tbody v-for="item in pagedAssignments" :key="item.id">
          <tr class="transition-colors hover:bg-gray-50/70">
            <td class="px-2 py-4 align-middle sm:px-4">
              <p class="break-words text-sm font-semibold text-gray-900">{{ item.activityName || '未命名活動' }}</p>
              <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span class="min-w-0 break-all text-xs text-gray-400">#{{ item.id }}</span>
                <span class="sr-only">案件狀態</span>
                <ActivityStatusBadge :status="item.applicationStatus" class="max-w-full" />
              </div>
            </td>
            <td class="px-2 py-4 align-middle text-sm text-gray-600 sm:px-4">
              <p class="break-words font-medium text-gray-700">{{ item.organizationName || '-' }}</p>
              <div v-if="item.applicant" class="mt-2 space-y-1.5 text-xs">
                <p class="flex min-w-0 items-center gap-1.5">
                  <span class="shrink-0 text-gray-400">帳號</span>
                  <span class="min-w-0 break-all font-mono text-gray-600">{{ item.applicant.account || '-' }}</span>
                  <button
                    v-if="item.applicant.account"
                    type="button"
                    class="shrink-0 rounded p-1 transition"
                    :class="copiedCredentialKey === `${item.id}:account` ? 'bg-teal-50 text-teal-700' : 'text-gray-400 hover:bg-gray-100 hover:text-gray-700'"
                    :aria-label="copiedCredentialKey === `${item.id}:account` ? '活動單位帳號已複製' : '複製活動單位帳號'"
                    :title="copiedCredentialKey === `${item.id}:account` ? '已複製' : '複製帳號'"
                    @click="copyApplicantCredential(item, 'account')"
                  >
                    <LucideCheck v-if="copiedCredentialKey === `${item.id}:account`" class="h-3.5 w-3.5" />
                    <LucideCopy v-else class="h-3.5 w-3.5" />
                  </button>
                </p>
                <div class="flex min-w-0 items-center gap-1.5">
                  <span class="shrink-0 text-gray-400">密碼</span>
                  <template v-if="revealedApplicantPasswords[item.id]">
                    <span class="min-w-0 break-all font-mono text-gray-700">{{ revealedApplicantPasswords[item.id] }}</span>
                    <button
                      type="button"
                      class="shrink-0 rounded p-1 transition"
                      :class="copiedCredentialKey === `${item.id}:password` ? 'bg-teal-50 text-teal-700' : 'text-gray-400 hover:bg-gray-100 hover:text-gray-700'"
                      :aria-label="copiedCredentialKey === `${item.id}:password` ? '活動單位密碼已複製' : '複製活動單位密碼'"
                      :title="copiedCredentialKey === `${item.id}:password` ? '已複製' : '複製密碼'"
                      @click="copyApplicantCredential(item, 'password')"
                    >
                      <LucideCheck v-if="copiedCredentialKey === `${item.id}:password`" class="h-3.5 w-3.5" />
                      <LucideCopy v-else class="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      class="shrink-0 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                      :aria-label="`隱藏 ${item.organizationName || '活動單位'}的密碼`"
                      title="隱藏密碼"
                      @click="hideApplicantPassword(item.id)"
                    >
                      <LucideEyeOff class="h-3.5 w-3.5" />
                    </button>
                  </template>
                  <template v-else-if="item.applicant.passwordConfigured">
                    <span class="font-mono tracking-wider text-gray-400">••••••••</span>
                    <button
                      type="button"
                      class="shrink-0 rounded px-1.5 py-1 font-medium text-teal-700 hover:bg-teal-50 hover:text-teal-800"
                      @click="openCredentialUnlockModal(item)"
                    >
                      解鎖
                    </button>
                  </template>
                  <span v-else class="text-amber-600">尚未設定</span>
                </div>
              </div>
              <p v-else class="mt-2 text-xs text-gray-400">尚無活動單位帳號</p>
            </td>
            <td class="hidden px-4 py-4 align-middle xl:table-cell">
              <dl class="space-y-1.5">
                <div v-for="date in assignmentDateItems(item)" :key="date.label" class="flex flex-wrap items-baseline gap-x-2">
                  <dt class="shrink-0 text-xs text-gray-500">{{ date.label }}</dt>
                  <dd class="text-xs text-gray-700 tabular-nums">{{ date.value }}</dd>
                </div>
              </dl>
            </td>
            <td class="px-2 py-4 align-middle sm:px-4">
              <div v-if="assignedPerson(item)" class="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center">
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-semibold text-teal-800">
                  {{ personInitial(assignedPerson(item)!) }}
                </span>
                <div class="min-w-0">
                  <p class="break-words text-sm font-medium text-gray-800">{{ assignedPerson(item)!.name }}</p>
                  <p class="break-words text-xs text-gray-500">{{ ROLE_LABELS[assignedPerson(item)!.role] }}</p>
                </div>
              </div>
              <span v-else class="inline-flex max-w-full items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
                <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                <span class="break-words">尚未指派</span>
              </span>
            </td>
            <td class="px-2 py-4 align-middle sm:px-4">
              <div class="flex flex-col items-stretch gap-2 xl:flex-row xl:items-center xl:justify-end">
                <NuxtLink
                  :to="`/admin/operations/${item.id}`"
                  class="inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-gray-300 bg-white px-2 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:px-3"
                >
                  <LucideEye class="h-4 w-4 shrink-0" />
                  活動詳情
                </NuxtLink>
                <button
                  type="button"
                  class="inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-teal-700 px-2 py-2 text-sm font-medium text-white hover:bg-teal-800 sm:px-3"
                  @click="openAssignmentModal(item)"
                >
                  <LucideUserRoundCog class="h-4 w-4 shrink-0" />
                  {{ assignedPerson(item) ? '調整' : '指派' }}
                </button>
              </div>
            </td>
          </tr>
          <tr class="xl:hidden">
            <td colspan="4" class="px-2 pb-4 sm:px-4">
              <dl class="space-y-1.5 rounded-md bg-gray-50 px-3 py-2.5">
                <div v-for="date in assignmentDateItems(item)" :key="date.label" class="flex flex-wrap items-baseline gap-x-2">
                  <dt class="shrink-0 text-xs text-gray-500">{{ date.label }}</dt>
                  <dd class="text-xs text-gray-700 tabular-nums">{{ date.value }}</dd>
                </div>
              </dl>
            </td>
          </tr>
        </tbody>
        <tbody v-if="status !== 'pending' && matchingAssignments.length === 0">
          <tr>
            <td colspan="5" class="px-4 py-12 text-center">
              <LucideClipboardList class="mx-auto h-10 w-10 text-gray-300" />
              <p class="mt-3 text-sm text-gray-500">
                {{ filterMode === 'all' && !searchQuery ? '目前沒有可指派活動' : '沒有符合篩選條件的活動' }}
              </p>
            </td>
          </tr>
        </tbody>
      </table>

      <ActivityUnitsPagination
        :page="page"
        :total-pages="totalPages"
        :disabled="status === 'pending'"
        aria-label="活動指派清單分頁"
        @change="page = $event"
      />
    </div>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="statisticsModal"
          class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/60 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="statistics-modal-title"
          @click.self="closeStatisticsModal"
          @keydown.esc="closeStatisticsModal"
        >
          <section class="modal-panel flex max-h-[calc(100vh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
            <div class="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-6">
              <div class="flex min-w-0 items-center gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <LucideChartNoAxesColumnIncreasing class="h-5 w-5" />
                </span>
                <div>
                  <h2 id="statistics-modal-title" class="text-lg font-semibold text-gray-900">{{ statisticsTitle }}</h2>
                  <p class="mt-0.5 text-sm text-gray-500">共 {{ activeStatistics.total }} 件，包含未指派案件</p>
                </div>
              </div>
              <button
                type="button"
                class="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                aria-label="關閉案件統計視窗"
                @click="closeStatisticsModal"
              >
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              <label v-if="statisticsModal === 'year'" class="mb-5 block">
                <span class="mb-1.5 block text-sm font-medium text-gray-700">選擇年份</span>
                <select
                  v-model.number="selectedYear"
                  class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                >
                  <option v-for="year in availableYears" :key="year" :value="year">{{ year }} 年</option>
                </select>
              </label>

              <div class="space-y-3">
                <div
                  v-for="(row, index) in activeStatistics.rows"
                  :key="row.id"
                  class="rounded-xl border p-4"
                  :class="row.unassigned ? 'border-amber-200 bg-amber-50' : 'border-gray-200 bg-white'"
                >
                  <div class="flex items-center justify-between gap-4">
                    <div class="flex min-w-0 items-center gap-3">
                      <span
                        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                        :class="row.unassigned ? 'bg-amber-100 text-amber-700' : 'bg-teal-100 text-teal-800'"
                      >
                        <LucideUserRoundX v-if="row.unassigned" class="h-4 w-4" />
                        <template v-else>{{ index + 1 }}</template>
                      </span>
                      <span class="truncate text-sm font-medium text-gray-800">{{ row.name }}</span>
                    </div>
                    <span class="shrink-0 text-sm font-semibold" :class="row.unassigned ? 'text-amber-800' : 'text-gray-900'">
                      {{ row.count }} 件
                    </span>
                  </div>
                  <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100">
                    <div
                      class="h-full rounded-full"
                      :class="row.unassigned ? 'bg-amber-400' : 'bg-teal-600'"
                      :style="{ width: `${(row.count / maxStatisticCount) * 100}%` }"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </Transition>

      <Transition name="modal-fade">
        <div
          v-if="credentialUnlockItem"
          class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/60 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="credential-unlock-modal-title"
          @click.self="closeCredentialUnlockModal()"
          @keydown.esc="closeCredentialUnlockModal()"
        >
          <form
            class="modal-panel w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5"
            tabindex="-1"
            @submit.prevent="unlockApplicantCredentials"
          >
            <div class="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-6">
              <div class="flex min-w-0 items-start gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <LucideLockKeyhole class="h-5 w-5" />
                </span>
                <div class="min-w-0">
                  <h2 id="credential-unlock-modal-title" class="text-lg font-semibold text-gray-900">解鎖活動單位密碼</h2>
                  <p class="mt-0.5 truncate text-sm text-gray-500">
                    {{ credentialUnlockItem.organizationName || credentialUnlockItem.activityName || '活動單位' }}
                  </p>
                </div>
              </div>
              <button
                type="button"
                :disabled="!!credentialUnlockingId"
                class="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50"
                aria-label="關閉密碼解鎖視窗"
                @click="closeCredentialUnlockModal()"
              >
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="px-5 py-5 sm:px-6">
              <p class="text-sm leading-6 text-gray-600">
                請輸入您目前登入的管理員或維運管理人員密碼，以查看活動單位密碼。
              </p>
              <label class="mt-4 block">
                <span class="mb-1.5 block text-sm font-medium text-gray-700">人員密碼</span>
                <input
                  ref="credentialPasswordInput"
                  v-model="personnelPassword"
                  required
                  type="password"
                  autocomplete="current-password"
                  class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                  placeholder="請輸入目前登入帳號的密碼"
                >
              </label>
              <p v-if="credentialErrorMessage" class="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {{ credentialErrorMessage }}
              </p>
            </div>

            <div class="flex flex-col-reverse gap-2 border-t border-gray-100 bg-gray-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                :disabled="!!credentialUnlockingId"
                class="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                @click="closeCredentialUnlockModal()"
              >
                取消
              </button>
              <button
                type="submit"
                :disabled="!personnelPassword || !!credentialUnlockingId"
                class="inline-flex min-w-[104px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <LucideLoader2 v-if="credentialUnlockingId" class="h-4 w-4 animate-spin" />
                <LucideKeyRound v-else class="h-4 w-4" />
                {{ credentialUnlockingId ? '驗證中' : '解鎖' }}
              </button>
            </div>
          </form>
        </div>
      </Transition>

      <Transition name="modal-fade">
        <div
          v-if="activeAssignment"
          class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/60 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assignment-modal-title"
          @click.self="closeAssignmentModal()"
          @keydown.esc="closeAssignmentModal()"
        >
          <form
            ref="modalPanel"
            class="modal-panel flex max-h-[calc(100vh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5"
            tabindex="-1"
            @submit.prevent="saveAssignment"
          >
            <div class="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-6">
              <div class="flex min-w-0 items-start gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <LucideUserRoundCog class="h-5 w-5" />
                </span>
                <div class="min-w-0">
                  <h2 id="assignment-modal-title" class="text-lg font-semibold text-gray-900">
                    指派{{ DEPARTMENT_LABELS[props.department] }}人員
                  </h2>
                  <p class="mt-0.5 truncate text-sm text-gray-500">
                    {{ activeAssignment.activityName || '未命名活動' }}
                  </p>
                </div>
              </div>
              <button
                type="button"
                :disabled="!!savingId"
                class="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50"
                aria-label="關閉指派視窗"
                @click="closeAssignmentModal()"
              >
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              <div class="grid gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <p class="text-xs font-medium text-gray-400">活動單位</p>
                  <p class="mt-1 font-medium text-gray-700">{{ activeAssignment.organizationName || '-' }}</p>
                </div>
                <dl class="space-y-1.5">
                  <div v-for="date in assignmentDateItems(activeAssignment)" :key="date.label" class="flex flex-wrap items-baseline gap-x-2">
                    <dt class="shrink-0 text-xs text-gray-500">{{ date.label }}</dt>
                    <dd class="text-xs font-medium text-gray-700 tabular-nums">{{ date.value }}</dd>
                  </div>
                </dl>
              </div>

              <div class="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h3 class="text-sm font-semibold text-gray-900">選擇負責人員</h3>
                  <p class="mt-1 text-xs text-gray-500">每個活動可指派一位主要負責人。</p>
                </div>
                <label class="relative block w-full sm:w-64">
                  <LucideSearch class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    v-model="staffSearch"
                    type="search"
                    class="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-700 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                    placeholder="搜尋姓名或帳號"
                  >
                </label>
              </div>

              <div
                v-if="isRemovingAssignment"
                class="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800"
              >
                <LucideTriangleAlert class="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p class="text-sm font-semibold">即將取消目前指派</p>
                  <p class="mt-1 text-xs leading-5 text-red-700">
                    儲存後，此活動將不再顯示於原維運人員的活動清單。
                  </p>
                </div>
              </div>

              <div class="mt-3 grid gap-2 sm:grid-cols-2">
                <label
                  v-for="person in filteredStaff"
                  :key="person.id"
                  class="flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors"
                  :class="modalAssigneeId === person.id
                    ? 'border-teal-500 bg-teal-50 ring-1 ring-teal-200'
                    : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'"
                >
                  <input
                    v-model="modalAssigneeId"
                    type="radio"
                    name="modal-assignee"
                    :value="person.id"
                    class="h-4 w-4 shrink-0 border-gray-300 text-teal-700 focus:ring-teal-600"
                  >
                  <span
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                    :class="modalAssigneeId === person.id ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-600'"
                  >
                    {{ personInitial(person) }}
                  </span>
                  <span class="min-w-0">
                    <span class="block truncate text-sm font-medium text-gray-800">{{ person.name }}</span>
                    <span class="block truncate text-xs text-gray-500">
                      {{ ROLE_LABELS[person.role] }} · {{ person.account }}
                    </span>
                  </span>
                </label>
              </div>

              <div v-if="filteredStaff.length === 0" class="mt-3 rounded-xl border-2 border-dashed border-gray-200 py-8 text-center">
                <LucideUserSearch class="mx-auto h-8 w-8 text-gray-300" />
                <p class="mt-2 text-sm text-gray-500">找不到符合條件的人員</p>
              </div>

              <p v-if="errorMessage" class="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {{ errorMessage }}
              </p>
            </div>

            <div class="flex flex-col gap-3 border-t border-gray-100 bg-gray-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <button
                  v-if="assignedPerson(activeAssignment) && !isRemovingAssignment"
                  type="button"
                  :disabled="!!savingId"
                  class="inline-flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 sm:w-auto"
                  @click="prepareUnassign"
                >
                  <LucideUserRoundX class="h-4 w-4" />
                  取消指派
                </button>
                <button
                  v-else-if="isRemovingAssignment"
                  type="button"
                  :disabled="!!savingId"
                  class="inline-flex w-full items-center justify-center rounded-lg px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50 sm:w-auto"
                  @click="keepCurrentAssignment"
                >
                  保留目前指派
                </button>
              </div>

              <div class="flex flex-col-reverse gap-2 sm:flex-row">
                <button
                  type="button"
                  :disabled="!!savingId"
                  class="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  @click="closeAssignmentModal()"
                >
                  關閉
                </button>
                <button
                  type="submit"
                  :disabled="!modalAssignmentChanged || !!savingId"
                  class="inline-flex min-w-[112px] items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  :class="isRemovingAssignment ? 'bg-red-600 hover:bg-red-700' : 'bg-teal-700 hover:bg-teal-800'"
                >
                  <LucideLoader2 v-if="savingId" class="h-4 w-4 animate-spin" />
                  <LucideUserRoundX v-else-if="isRemovingAssignment" class="h-4 w-4" />
                  <LucideUserCheck v-else class="h-4 w-4" />
                  {{ savingId ? '儲存中' : isRemovingAssignment ? '確認取消指派' : '儲存指派' }}
                </button>
              </div>
            </div>
          </form>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
