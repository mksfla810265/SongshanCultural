<script setup lang="ts">
import { INDOOR_VENUES, OUTDOOR_VENUES, VENUES } from '~~/shared/constants/venues'
import type { BusinessVerifyRequest, BusinessVerifyResponse } from '~~/shared/types'

definePageMeta({ layout: 'admin' })

interface VerifyForm {
  applicationId: string
  activityName: string
  applyDateMoveInStart: string
  applyDateMoveInEnd: string
  applyDateActivityStart: string
  applyDateActivityEnd: string
  applyDateMoveOutStart: string
  applyDateMoveOutEnd: string
  applyDateOther: string
  organizationName: string
  businessNumber: string
  contactName: string
  contactPhones: string[]
  responsiblePerson: string
  activityFormat: string
  venueIds: string[]
}

interface VerifyFilter {
  keyword: string
  approvedStart: string
  approvedEnd: string
}

interface ApprovedApplicationItem {
  id: string
  status: string
  updatedAt?: string | null
  businessVerifiedAt?: string | null
  applicant?: {
    id?: string | null
    name?: string | null
    email?: string | null
  } | null
  basicInfo?: {
    organizationName?: string | null
    unifiedBusinessNumber?: string | null
    activityName?: string | null
    activityDescription?: string | null
    venueIds?: string[] | null
    moveInStartDate?: string | null
    moveInEndDate?: string | null
    activityStartDate?: string | null
    activityEndDate?: string | null
    moveOutStartDate?: string | null
    moveOutEndDate?: string | null
    elseDate?: string | null
    primaryContact?: {
      name?: string | null
      phone?: string | null
    } | null
    phoneList?: string[] | null
  } | null
}

const notificationStore = useNotificationStore()
const submitting = ref(false)
const showCreateForm = ref(false)

const filters = reactive<VerifyFilter>({
  keyword: '',
  approvedStart: '',
  approvedEnd: '',
})

const form = reactive<VerifyForm>({
  applicationId: '',
  activityName: '',
  applyDateMoveInStart: '',
  applyDateMoveInEnd: '',
  applyDateActivityStart: '',
  applyDateActivityEnd: '',
  applyDateMoveOutStart: '',
  applyDateMoveOutEnd: '',
  applyDateOther: '',
  organizationName: '',
  businessNumber: '',
  contactName: '',
  contactPhones: [''],
  responsiblePerson: '',
  activityFormat: '',
  venueIds: [],
})

const { data: approvedRaw, status: approvedStatus, refresh: refreshApprovedList } = useFetch<ApprovedApplicationItem[]>('/api/applications', {
  query: {
    status: 'approved',
    page: 1,
    pageSize: 200,
  },
})

const selectedVenues = computed(() => VENUES.filter((venue) => form.venueIds.includes(venue.id)))
const canAddPhone = computed(() => form.contactPhones.every((phone) => phone.trim().length > 0))
const hasContactPhone = computed(() => form.contactPhones.some((phone) => phone.trim().length > 0))
const isEditMode = computed(() => form.applicationId.trim().length > 0)
const dateFieldPrevious = reactive<Record<string, string>>({
  applyDateMoveInStart: '',
  applyDateMoveInEnd: '',
  applyDateActivityStart: '',
  applyDateActivityEnd: '',
  applyDateMoveOutStart: '',
  applyDateMoveOutEnd: '',
})
const minSelectableDate = computed(() => '1900-01-01')
function getApprovedTime(item: ApprovedApplicationItem) {
  return item.businessVerifiedAt || item.updatedAt || ''
}

function dateOnly(value?: string | null) {
  return value ? value.slice(0, 10) : ''
}

function toTimestamp(value?: string | null) {
  if (!value) return 0
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? 0 : time
}

const approvedApplications = computed(() => {
  const keyword = filters.keyword.trim().toLowerCase()

  return [...(approvedRaw.value ?? [])]
    .filter((item) => item.status === 'approved')
    .filter((item) => {
      if (!keyword) return true
      const keywords = [
        item.id,
        item.basicInfo?.organizationName ?? '',
        item.basicInfo?.activityName ?? '',
      ]
      return keywords.some((text) => text.toLowerCase().includes(keyword))
    })
    .filter((item) => {
      const approvedDate = dateOnly(getApprovedTime(item))
      if (filters.approvedStart && (!approvedDate || approvedDate < filters.approvedStart)) return false
      if (filters.approvedEnd && (!approvedDate || approvedDate > filters.approvedEnd)) return false
      return true
    })
    .sort((a, b) => toTimestamp(getApprovedTime(b)) - toTimestamp(getApprovedTime(a)))
})

function formatDateTime(value?: string | null) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-TW')
}

function formatPeriod(item: ApprovedApplicationItem) {
  const start = item.basicInfo?.activityStartDate
  const end = item.basicInfo?.activityEndDate
  if (start && end) return `${start} ~ ${end}`
  if (start) return `${start} ~`
  if (end) return `~ ${end}`
  return '-'
}

function isDateRangeValid(start: string, end: string) {
  return Boolean(start && end && start <= end)
}

function hasOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && bStart <= aEnd
}

function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  date.setDate(date.getDate() + days)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function diffDays(from: string, to: string) {
  const a = new Date(`${from}T00:00:00`)
  const b = new Date(`${to}T00:00:00`)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24))
}

function applyLinkedDateAdjustment(field: keyof Pick<VerifyForm,
  'applyDateMoveInStart' | 'applyDateMoveInEnd' | 'applyDateActivityStart' | 'applyDateActivityEnd' | 'applyDateMoveOutStart' | 'applyDateMoveOutEnd'>) {
  const pushRange = (
    prevEnd: string,
    nextStart: string,
    nextEnd: string,
    setStart: (v: string) => void,
    setEnd: (v: string) => void,
  ) => {
    if (!prevEnd || !nextStart || !nextEnd) return
    const shiftedStart = shiftDate(prevEnd, 1)
    const delta = diffDays(nextStart, shiftedStart)
    setStart(shiftedStart)
    setEnd(shiftDate(nextEnd, delta))
  }

  const pullPrevEnd = (prevEnd: string, nextStart: string, setPrevEnd: (v: string) => void) => {
    if (!prevEnd || !nextStart) return
    setPrevEnd(shiftDate(nextStart, -1))
  }

  // Move-in pushes Activity, and cascades to Move-out if needed
  if (field === 'applyDateMoveInStart' || field === 'applyDateMoveInEnd') {
    pushRange(
      form.applyDateMoveInEnd,
      form.applyDateActivityStart,
      form.applyDateActivityEnd,
      (v) => { form.applyDateActivityStart = v },
      (v) => { form.applyDateActivityEnd = v },
    )
    pushRange(
      form.applyDateActivityEnd,
      form.applyDateMoveOutStart,
      form.applyDateMoveOutEnd,
      (v) => { form.applyDateMoveOutStart = v },
      (v) => { form.applyDateMoveOutEnd = v },
    )
  }

  // Activity start pulls Move-in end backward if needed
  if (field === 'applyDateActivityStart') {
    pullPrevEnd(form.applyDateMoveInEnd, form.applyDateActivityStart, (v) => { form.applyDateMoveInEnd = v })
    pushRange(
      form.applyDateActivityEnd,
      form.applyDateMoveOutStart,
      form.applyDateMoveOutEnd,
      (v) => { form.applyDateMoveOutStart = v },
      (v) => { form.applyDateMoveOutEnd = v },
    )
  }

  // Activity pushes Move-out
  if (field === 'applyDateActivityEnd') {
    pushRange(
      form.applyDateActivityEnd,
      form.applyDateMoveOutStart,
      form.applyDateMoveOutEnd,
      (v) => { form.applyDateMoveOutStart = v },
      (v) => { form.applyDateMoveOutEnd = v },
    )
  }

  // Move-out start pulls Activity end backward if needed
  if (field === 'applyDateMoveOutStart') {
    pullPrevEnd(form.applyDateActivityEnd, form.applyDateMoveOutStart, (v) => { form.applyDateActivityEnd = v })
  }
}

function validateDateField(field: keyof Pick<VerifyForm,
  'applyDateMoveInStart' | 'applyDateMoveInEnd' | 'applyDateActivityStart' | 'applyDateActivityEnd' | 'applyDateMoveOutStart' | 'applyDateMoveOutEnd'>) {
  const value = form[field]
  if (!value) return true

  const rollbackValue = isEditMode.value ? dateFieldPrevious[field] : ''
  const snapshot = {
    applyDateMoveInStart: form.applyDateMoveInStart,
    applyDateMoveInEnd: form.applyDateMoveInEnd,
    applyDateActivityStart: form.applyDateActivityStart,
    applyDateActivityEnd: form.applyDateActivityEnd,
    applyDateMoveOutStart: form.applyDateMoveOutStart,
    applyDateMoveOutEnd: form.applyDateMoveOutEnd,
  }
  const restoreSnapshot = () => {
    form.applyDateMoveInStart = snapshot.applyDateMoveInStart
    form.applyDateMoveInEnd = snapshot.applyDateMoveInEnd
    form.applyDateActivityStart = snapshot.applyDateActivityStart
    form.applyDateActivityEnd = snapshot.applyDateActivityEnd
    form.applyDateMoveOutStart = snapshot.applyDateMoveOutStart
    form.applyDateMoveOutEnd = snapshot.applyDateMoveOutEnd
  }

  applyLinkedDateAdjustment(field)

  const ranges = [
    { start: form.applyDateMoveInStart, end: form.applyDateMoveInEnd, label: '進場' },
    { start: form.applyDateActivityStart, end: form.applyDateActivityEnd, label: '活動' },
    { start: form.applyDateMoveOutStart, end: form.applyDateMoveOutEnd, label: '撤場' },
  ]

  const startPoints = ranges.filter((range) => range.start)
  for (let i = 0; i < startPoints.length; i++) {
    for (let j = i + 1; j < startPoints.length; j++) {
      if (startPoints[i].start === startPoints[j].start) {
        restoreSnapshot()
        form[field] = rollbackValue
        notificationStore.add('warning', '日期不可用', `${startPoints[i].label}與${startPoints[j].label}起日不可相同`, 5000)
        return false
      }
    }
  }

  const endPoints = ranges.filter((range) => range.end)
  for (let i = 0; i < endPoints.length; i++) {
    for (let j = i + 1; j < endPoints.length; j++) {
      if (endPoints[i].end === endPoints[j].end) {
        restoreSnapshot()
        form[field] = rollbackValue
        notificationStore.add('warning', '日期不可用', `${endPoints[i].label}與${endPoints[j].label}訖日不可相同`, 5000)
        return false
      }
    }
  }

  const completedRanges = ranges.filter((range) => range.start && range.end)
  for (let i = 0; i < completedRanges.length; i++) {
    for (let j = i + 1; j < completedRanges.length; j++) {
      if (completedRanges[i].start === completedRanges[j].start || completedRanges[i].end === completedRanges[j].end) {
        restoreSnapshot()
        form[field] = rollbackValue
        notificationStore.add('warning', '日期不可用', `${ranges[i].label}與${ranges[j].label}起日或訖日不可相同`, 5000)
        return false
      }
      if (hasOverlap(ranges[i].start, ranges[i].end, ranges[j].start, ranges[j].end)) {
        restoreSnapshot()
        form[field] = rollbackValue
        notificationStore.add('warning', '日期重疊', `${ranges[i].label}與${ranges[j].label}時間不可重疊`, 5000)
        return false
      }
    }
  }

  dateFieldPrevious[field] = form[field]
  dateFieldPrevious.applyDateMoveInEnd = form.applyDateMoveInEnd
  dateFieldPrevious.applyDateActivityStart = form.applyDateActivityStart
  dateFieldPrevious.applyDateActivityEnd = form.applyDateActivityEnd
  dateFieldPrevious.applyDateMoveOutStart = form.applyDateMoveOutStart
  dateFieldPrevious.applyDateMoveOutEnd = form.applyDateMoveOutEnd
  return true
}

const dateRangesValid = computed(() => {
  return isDateRangeValid(form.applyDateMoveInStart, form.applyDateMoveInEnd)
    && isDateRangeValid(form.applyDateActivityStart, form.applyDateActivityEnd)
    && isDateRangeValid(form.applyDateMoveOutStart, form.applyDateMoveOutEnd)
})

const canApprove = computed(() => {
  return Boolean(
    form.activityName.trim()
      && dateRangesValid.value
      && form.organizationName.trim()
      && form.contactName.trim()
      && hasContactPhone.value
      && canAddPhone.value
      && form.responsiblePerson.trim()
      && form.activityFormat.trim()
      && form.venueIds.length > 0,
  )
})

function getValidationMessages() {
  const messages: string[] = []

  if (!form.activityName.trim()) messages.push('活動名稱')
  if (!form.organizationName.trim()) messages.push('申請單位')
  if (!form.contactName.trim()) messages.push('聯絡人')
  if (!form.responsiblePerson.trim()) messages.push('負責人')
  if (!form.activityFormat.trim()) messages.push('展覽/活動形式')
  if (form.venueIds.length === 0) messages.push('租用範圍')

  const dateRanges = [
    { label: '進場起訖日期', start: form.applyDateMoveInStart, end: form.applyDateMoveInEnd },
    { label: '活動起訖日期', start: form.applyDateActivityStart, end: form.applyDateActivityEnd },
    { label: '撤場起訖日期', start: form.applyDateMoveOutStart, end: form.applyDateMoveOutEnd },
  ]

  for (const range of dateRanges) {
    if (!range.start || !range.end) {
      messages.push(range.label)
    } else if (range.start > range.end) {
      messages.push(`${range.label}不可訖日早於起日`)
    }
  }

  if (!hasContactPhone.value) {
    messages.push('連絡電話至少一個')
  } else if (!canAddPhone.value) {
    messages.push('請填完所有連絡電話欄位')
  }

  return messages
}

function addPhone() {
  if (!canAddPhone.value) return
  form.contactPhones.push('')
}

function toggleVenue(venueId: string) {
  if (form.venueIds.includes(venueId)) {
    form.venueIds = form.venueIds.filter((id) => id !== venueId)
    return
  }
  form.venueIds = [...form.venueIds, venueId]
}

function removePhone(index: number) {
  if (form.contactPhones.length === 1) {
    form.contactPhones[0] = ''
    return
  }
  form.contactPhones.splice(index, 1)
}

function resetFilters() {
  filters.keyword = ''
  filters.approvedStart = ''
  filters.approvedEnd = ''
}

function openCreateForm(application?: ApprovedApplicationItem) {
  if (application) {
    const basicInfo = application.basicInfo
    form.applicationId = application.id
    form.activityName = basicInfo?.activityName ?? ''
    form.organizationName = basicInfo?.organizationName ?? ''
    form.businessNumber = basicInfo?.unifiedBusinessNumber ?? ''
    form.activityFormat = basicInfo?.activityDescription ?? ''
    form.venueIds = [...(basicInfo?.venueIds ?? [])]
    form.applyDateMoveInStart = basicInfo?.moveInStartDate ?? ''
    form.applyDateMoveInEnd = basicInfo?.moveInEndDate ?? ''
    form.applyDateActivityStart = basicInfo?.activityStartDate ?? ''
    form.applyDateActivityEnd = basicInfo?.activityEndDate ?? ''
    form.applyDateMoveOutStart = basicInfo?.moveOutStartDate ?? ''
    form.applyDateMoveOutEnd = basicInfo?.moveOutEndDate ?? ''
    form.applyDateOther = basicInfo?.elseDate ?? ''
    form.contactName = basicInfo?.primaryContact?.name ?? ''
    form.responsiblePerson = application.applicant?.name ?? ''

    const phones = (basicInfo?.phoneList?.length
      ? [...basicInfo.phoneList]
      : [basicInfo?.primaryContact?.phone ?? ''])
      .filter((phone) => phone !== '')

    form.contactPhones = phones.length > 0 ? phones : ['']
    dateFieldPrevious.applyDateMoveInStart = form.applyDateMoveInStart
    dateFieldPrevious.applyDateMoveInEnd = form.applyDateMoveInEnd
    dateFieldPrevious.applyDateActivityStart = form.applyDateActivityStart
    dateFieldPrevious.applyDateActivityEnd = form.applyDateActivityEnd
    dateFieldPrevious.applyDateMoveOutStart = form.applyDateMoveOutStart
    dateFieldPrevious.applyDateMoveOutEnd = form.applyDateMoveOutEnd
  }
  showCreateForm.value = true
}

function closeCreateForm() {
  showCreateForm.value = false
}

function openEmptyForm() {
  resetForm()
  showCreateForm.value = true
}

function resetForm() {
  form.applicationId = ''
  form.activityName = ''
  form.applyDateMoveInStart = ''
  form.applyDateMoveInEnd = ''
  form.applyDateActivityStart = ''
  form.applyDateActivityEnd = ''
  form.applyDateMoveOutStart = ''
  form.applyDateMoveOutEnd = ''
  form.applyDateOther = ''
  form.organizationName = ''
  form.businessNumber = ''
  form.contactName = ''
  form.contactPhones = ['']
  form.responsiblePerson = ''
  form.activityFormat = ''
  form.venueIds = []
  dateFieldPrevious.applyDateMoveInStart = ''
  dateFieldPrevious.applyDateMoveInEnd = ''
  dateFieldPrevious.applyDateActivityStart = ''
  dateFieldPrevious.applyDateActivityEnd = ''
  dateFieldPrevious.applyDateMoveOutStart = ''
  dateFieldPrevious.applyDateMoveOutEnd = ''
}

async function approveApplication() {
  if (!canApprove.value) {
    notificationStore.add('warning', '無法送出', `請完成：${getValidationMessages().join('、')}`, 7000)
    return
  }

  submitting.value = true
  const approvedAt = new Date().toISOString()

  try {
    const payload: BusinessVerifyRequest = {
      activityName: form.activityName.trim(),
      applicationDates: {
        moveIn: {
          start: form.applyDateMoveInStart,
          end: form.applyDateMoveInEnd,
        },
        activity: {
          start: form.applyDateActivityStart,
          end: form.applyDateActivityEnd,
        },
        moveOut: {
          start: form.applyDateMoveOutStart,
          end: form.applyDateMoveOutEnd,
        },
      },
      organizationName: form.organizationName.trim(),
      contactName: form.contactName.trim(),
      contactPhones: form.contactPhones.map((phone) => phone.trim()).filter(Boolean),
      responsiblePerson: form.responsiblePerson.trim(),
      activityFormat: form.activityFormat.trim(),
      venueIds: [...form.venueIds],
      venueNames: selectedVenues.value.map((venue) => venue.name),
      approved: true,
      approvedAt,
    }

    if (form.applicationId.trim()) payload.applicationId = form.applicationId.trim()
    if (form.applyDateOther.trim()) payload.applicationDates.other = form.applyDateOther.trim()
    if (form.businessNumber.trim()) payload.businessNumber = form.businessNumber.trim()

    const response = await $fetch<BusinessVerifyResponse>('/api/admin/business/verify', {
      method: 'POST',
      body: payload,
    })

    notificationStore.add('success', '已送出核准', response?.message ?? '活動單位申請資料已送出。')
    resetForm()
    closeCreateForm()
    await refreshApprovedList()
  } catch (error: any) {
    notificationStore.add(
      'error',
      '送出失敗',
      error?.data?.message || '請稍後再試，或確認後端核准 API 是否已開放。',
    )
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-gray-900">活動單位申請核准</h1>
      <p class="mt-1 text-sm text-gray-500">先篩選與瀏覽已核准活動，再新增核准資料</p>
    </div>

    <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div class="mb-4 flex items-center gap-2">
        <LucideFilter class="h-5 w-5 text-teal-700" />
        <h2 class="text-lg font-semibold text-gray-900">篩選條件</h2>
      </div>

      <div class="grid gap-4 md:grid-cols-3">
        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700">關鍵字</span>
          <input
            v-model="filters.keyword"
            type="text"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            placeholder="申請單位 / 活動名稱"
          />
        </label>

        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700">核准起日</span>
          <input
            v-model="filters.approvedStart"
            type="date"
            :max="filters.approvedEnd || undefined"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </label>

        <label class="block">
          <span class="mb-1 block text-sm font-medium text-gray-700">核准訖日</span>
          <input
            v-model="filters.approvedEnd"
            type="date"
            :min="filters.approvedStart || undefined"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </label>
      </div>

      <div class="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          @click="resetFilters"
        >
          <LucideEraser class="h-4 w-4" />
          清除篩選
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          @click="refreshApprovedList"
        >
          <LucideRefreshCw class="h-4 w-4" :class="{ 'animate-spin': approvedStatus === 'pending' }" />
          重新整理
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          @click="openEmptyForm"
        >
          <LucidePlus class="h-4 w-4" />
          新增活動單位
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="!showCreateForm"
          @click="closeCreateForm"
        >
          <LucideChevronsUp class="h-4 w-4" />
          收合表單
        </button>
      </div>
    </section>

    <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div class="mb-4 flex items-center gap-2">
        <LucideListChecks class="h-5 w-5 text-teal-700" />
        <h2 class="text-lg font-semibold text-gray-900">最新已核准活動單位</h2>
      </div>

      <div v-if="approvedStatus === 'pending'" class="flex justify-center py-10">
        <LucideLoader2 class="h-7 w-7 animate-spin text-teal-700" />
      </div>

      <div
        v-else-if="approvedApplications.length === 0"
        class="rounded-lg border-2 border-dashed border-gray-200 py-10 text-center text-sm text-gray-500"
      >
        找不到符合條件的核准資料
      </div>

      <div v-else class="overflow-x-auto rounded-lg border border-gray-200">
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">核准時間</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">申請單位</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">活動名稱</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">活動期間</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">Email</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 bg-white">
            <tr v-for="application in approvedApplications" :key="application.id" class="hover:bg-gray-50">
              <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                {{ formatDateTime(getApprovedTime(application)) }}
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                {{ application.basicInfo?.organizationName || '-' }}
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                {{ application.basicInfo?.activityName || '-' }}
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                {{ formatPeriod(application) }}
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                {{ application.applicant?.email || '-' }}
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-right">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  @click="openCreateForm(application)"
                >
                  <LucideSquarePen class="h-3.5 w-3.5" />
                  調整
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <Transition name="expand">
      <form v-if="showCreateForm" class="space-y-6" @submit.prevent="approveApplication">
        <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="mb-5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2">
              <LucideClipboardCheck class="h-5 w-5 text-teal-700" />
              <h2 class="text-lg font-semibold text-gray-900">{{ isEditMode ? '活動單位資料' : '新增核准活動單位' }}</h2>
            </div>
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              @click="closeCreateForm"
            >
              <LucideX class="h-4 w-4" />
              收合
            </button>
          </div>

          <div class="grid gap-5 sm:grid-cols-2">
            <label class="block sm:col-span-2">
              <span class="mb-1 block text-sm font-medium text-gray-700">活動名稱 <span class="text-red-500">*</span></span>
              <input
                v-model="form.activityName"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入活動名稱"
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">申請單位/公司 <span class="text-red-500">*</span></span>
              <input
                v-model="form.organizationName"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入申請單位或公司"
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">統一編號</span>
              <input
                v-model="form.businessNumber"
                type="text"
                inputmode="numeric"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入統一編號"
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">聯絡人 <span class="text-red-500">*</span></span>
              <input
                v-model="form.contactName"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入聯絡人"
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">負責人 <span class="text-red-500">*</span></span>
              <input
                v-model="form.responsiblePerson"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入負責人"
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">展覽/活動形式 <span class="text-red-500">*</span></span>
              <input
                v-model="form.activityFormat"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入展覽或活動形式"
              />
            </label>

            <fieldset class="space-y-4 sm:col-span-2">
              <legend class="text-sm font-medium text-gray-700">租用範圍 <span class="text-red-500">*</span></legend>
              <div>
                <h3 class="mb-2 text-sm font-medium text-gray-600">室內場地</h3>
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  <label
                    v-for="venue in INDOOR_VENUES"
                    :key="venue.id"
                    class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
                    :class="form.venueIds.includes(venue.id)
                      ? 'border-teal-500 bg-teal-50 text-teal-700'
                      : 'border-gray-200 hover:border-gray-300'"
                  >
                    <input
                      type="checkbox"
                      :value="venue.id"
                      :checked="form.venueIds.includes(venue.id)"
                      class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                      @change="toggleVenue(venue.id)"
                    />
                    {{ venue.name }}
                  </label>
                </div>
              </div>
              <div>
                <h3 class="mb-2 text-sm font-medium text-gray-600">室外場地</h3>
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  <label
                    v-for="venue in OUTDOOR_VENUES"
                    :key="venue.id"
                    class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
                    :class="form.venueIds.includes(venue.id)
                      ? 'border-teal-500 bg-teal-50 text-teal-700'
                      : 'border-gray-200 hover:border-gray-300'"
                  >
                    <input
                      type="checkbox"
                      :value="venue.id"
                      :checked="form.venueIds.includes(venue.id)"
                      class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                      @change="toggleVenue(venue.id)"
                    />
                    {{ venue.name }}
                  </label>
                </div>
              </div>
            </fieldset>
          </div>
        </section>

        <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="mb-5 flex items-center gap-2">
            <LucideCalendarDays class="h-5 w-5 text-teal-700" />
            <h2 class="text-lg font-semibold text-gray-900">申請時間</h2>
          </div>

          <div class="grid gap-5 lg:grid-cols-3">
            <fieldset class="space-y-3">
              <legend class="text-sm font-medium text-gray-700">進場 <span class="text-red-500">*</span></legend>
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <label class="block">
                  <span class="mb-1 block text-xs text-gray-500">起日 <span class="text-red-500">*</span></span>
                  <input
                    v-model="form.applyDateMoveInStart"
                    type="date"
                    :min="minSelectableDate"
                    :max="form.applyDateMoveInEnd || undefined"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    @change="validateDateField('applyDateMoveInStart')"
                  />
                </label>
                <label class="block">
                  <span class="mb-1 block text-xs text-gray-500">訖日 <span class="text-red-500">*</span></span>
                  <input
                    v-model="form.applyDateMoveInEnd"
                    type="date"
                    :min="form.applyDateMoveInStart || minSelectableDate"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    @change="validateDateField('applyDateMoveInEnd')"
                  />
                </label>
              </div>
            </fieldset>

            <fieldset class="space-y-3">
              <legend class="text-sm font-medium text-gray-700">活動 <span class="text-red-500">*</span></legend>
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <label class="block">
                  <span class="mb-1 block text-xs text-gray-500">起日 <span class="text-red-500">*</span></span>
                  <input
                    v-model="form.applyDateActivityStart"
                    type="date"
                    :min="minSelectableDate"
                    :max="form.applyDateActivityEnd || undefined"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    @change="validateDateField('applyDateActivityStart')"
                  />
                </label>
                <label class="block">
                  <span class="mb-1 block text-xs text-gray-500">訖日 <span class="text-red-500">*</span></span>
                  <input
                    v-model="form.applyDateActivityEnd"
                    type="date"
                    :min="form.applyDateActivityStart || minSelectableDate"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    @change="validateDateField('applyDateActivityEnd')"
                  />
                </label>
              </div>
            </fieldset>

            <fieldset class="space-y-3">
              <legend class="text-sm font-medium text-gray-700">撤場 <span class="text-red-500">*</span></legend>
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <label class="block">
                  <span class="mb-1 block text-xs text-gray-500">起日 <span class="text-red-500">*</span></span>
                  <input
                    v-model="form.applyDateMoveOutStart"
                    type="date"
                    :min="minSelectableDate"
                    :max="form.applyDateMoveOutEnd || undefined"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    @change="validateDateField('applyDateMoveOutStart')"
                  />
                </label>
                <label class="block">
                  <span class="mb-1 block text-xs text-gray-500">訖日 <span class="text-red-500">*</span></span>
                  <input
                    v-model="form.applyDateMoveOutEnd"
                    type="date"
                    :min="form.applyDateMoveOutStart || minSelectableDate"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    @change="validateDateField('applyDateMoveOutEnd')"
                  />
                </label>
              </div>
            </fieldset>
          </div>

          <label class="mt-5 block">
            <span class="mb-1 block text-sm font-medium text-gray-700">其他</span>
            <input
              v-model="form.applyDateOther"
              type="text"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="請輸入其他時間說明"
            />
          </label>
        </section>

        <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="mb-5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2">
              <LucidePhone class="h-5 w-5 text-teal-700" />
              <h2 class="text-lg font-semibold text-gray-900">連絡電話 <span class="text-red-500">*</span></h2>
            </div>
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              :disabled="!canAddPhone"
              :title="canAddPhone ? '新增連絡電話' : '請先填完目前電話欄位'"
              @click="addPhone"
            >
              <LucidePlus class="h-4 w-4" />
              新增
            </button>
          </div>

          <div class="space-y-3">
            <div
              v-for="(_, index) in form.contactPhones"
              :key="index"
              class="grid gap-2 sm:grid-cols-[1fr_auto]"
            >
              <input
                v-model="form.contactPhones[index]"
                type="text"
                inputmode="tel"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                :placeholder="`請輸入連絡電話 ${index + 1}`"
              />
              <button
                type="button"
                class="inline-flex h-10 items-center justify-center rounded-lg border border-gray-300 px-3 text-gray-500 hover:bg-gray-50 hover:text-red-600"
                title="移除連絡電話"
                @click="removePhone(index)"
              >
                <LucideTrash2 class="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        <div class="flex flex-col-reverse gap-3 border-t border-gray-200 pt-6 sm:flex-row sm:justify-end">
          <button
            v-if="!isEditMode"
            type="button"
            class="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            @click="resetForm"
          >
            <LucideRotateCcw class="h-4 w-4" />
            重設
          </button>
          <button
            type="submit"
            class="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
            :disabled="submitting"
          >
            <LucideLoader2 v-if="submitting" class="h-4 w-4 animate-spin" />
            <LucideBadgeCheck v-else class="h-4 w-4" />
            {{ isEditMode ? '修改資料' : '核准申請' }}
          </button>
        </div>
      </form>
    </Transition>
  </div>
</template>

<style scoped>
.expand-enter-active,
.expand-leave-active {
  transition: all 0.25s ease;
  transform-origin: top;
  overflow: hidden;
}

.expand-enter-from,
.expand-leave-to {
  opacity: 0;
  transform: translateY(-8px);
  max-height: 0;
}

.expand-enter-to,
.expand-leave-from {
  opacity: 1;
  transform: translateY(0);
  max-height: 4000px;
}
</style>
