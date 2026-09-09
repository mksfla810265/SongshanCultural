<script setup lang="ts">
import { INDOOR_VENUES, OUTDOOR_VENUES, VENUES } from '~~/shared/constants/venues'
import type { BusinessVerifyRequest, BusinessVerifyResponse, BusinessVerifyVenueDates } from '~~/shared/types'
import type { FileInfo } from '~/components/form/FileUpload.vue'
import DateRangePicker from '~/components/form/DateRangePicker.vue'
import { handleCaseClosureLockedError } from '~/utils/apiError'

definePageMeta({ layout: 'admin' })

interface DateRange {
  start: string
  end: string
}

interface VenueApplicationDates {
  clientKey?: string
  venueId: string
  venueName: string
  moveIn: DateRange
  activity: DateRange
  moveOut: DateRange
  other: string
}

interface BusinessContact {
  name: string
  phone: string
}

type MaybeArray<T> = T | T[] | null | undefined

interface VerifyForm {
  applicationId: string
  activityName: string
  organizationName: string
  businessNumber: string
  businessContacts: BusinessContact[]
  responsiblePerson: string
  activityFormat: string
  venueIds: string[]
  venueApplicationDates: Record<string, VenueApplicationDates[]>
  attachmentFiles: FileInfo[]
}

type VenueDateStage = 'moveIn' | 'activity' | 'moveOut'

interface DateRangeLimits {
  startMin?: string
  startMax?: string
  endMin?: string
  endMax?: string
}

interface VenueConflictResponse {
  conflict: boolean
  message?: string
  conflictWith?: {
    applicationId: string
    activityName?: string | null
    organizationName?: string | null
    stage: VenueDateStage
    start: string
    end: string
  } | null
}

interface VerifyFilter {
  keyword: string
  venueIds: string[]
  moveInStart: string
  moveInEnd: string
  activityStart: string
  activityEnd: string
  moveOutStart: string
  moveOutEnd: string
}

interface ApprovedApplicationItem {
  id: string
  status: string
  updatedAt?: string | null
  businessVerifiedAt?: string | null
  applicant?: {
    id?: string | null
    name?: string | null
    account?: string | null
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
    venueApplicationDates?: MaybeArray<VenueApplicationDates>
    businessContacts?: MaybeArray<BusinessContact>
    businessAttachmentFiles?: MaybeArray<FileInfo>
    businessAttachmentFileIds?: MaybeArray<string>
    primaryContact?: {
      name?: string | null
      phone?: string | null
    } | null
    phoneList?: string[] | null
  } | null
}

const notificationStore = useNotificationStore()
const { can } = usePermission()
const canManageActivityUnits = computed(() => can('write', 'activity-units'))
const submitting = ref(false)
const showCreateForm = ref(false)
const filtersExpanded = ref(true)
const pdfPreview = ref<{ file: FileInfo; url: string } | null>(null)
const pdfPreviewLoading = ref(false)
const repeatVenueId = ref<string | null>(null)
const repeatDays = ref('7')
const repeatDaysError = ref('')
const repeatDaysInput = ref<HTMLInputElement | null>(null)
const deleteTarget = ref<ApprovedApplicationItem | null>(null)
const deleting = ref(false)

const filters = reactive<VerifyFilter>({
  keyword: '',
  venueIds: [],
  moveInStart: '',
  moveInEnd: '',
  activityStart: '',
  activityEnd: '',
  moveOutStart: '',
  moveOutEnd: '',
})

const form = reactive<VerifyForm>({
  applicationId: '',
  activityName: '',
  organizationName: '',
  businessNumber: '',
  businessContacts: [{ name: '', phone: '' }],
  responsiblePerson: '',
  activityFormat: '',
  venueIds: [],
  venueApplicationDates: {},
  attachmentFiles: [],
})

const { data: approvedRaw, status: approvedStatus, refresh: refreshApprovedList } = useFetch<ApprovedApplicationItem[]>('/api/applications', {
  query: {
    status: 'draft,submitted,reviewing,approved,closed',
    page: 1,
    pageSize: 200,
  },
})

const statusLabels: Record<string, string> = {
  draft: '填寫中',
  submitted: '已送出',
  reviewing: '審核中',
  approved: '已核准',
  rejected: '退回',
  closed: '已結案',
}
const statusClasses: Record<string, string> = {
  draft: 'bg-orange-50 text-orange-700 ring-orange-100',
  submitted: 'bg-amber-50 text-amber-700 ring-amber-100',
  reviewing: 'bg-amber-50 text-amber-700 ring-amber-100',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  rejected: 'bg-red-50 text-red-700 ring-red-100',
  closed: 'bg-gray-100 text-gray-700 ring-gray-200',
}
function statusBadgeClass(status: string) {
  return ['inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset',
    statusClasses[status] ?? 'bg-gray-50 text-gray-600 ring-gray-100']
}
const currentApplicationStatus = computed(() =>
  approvedRaw.value?.find((item) => item.id === form.applicationId)?.status ?? '',
)

const selectedVenues = computed(() => VENUES.filter((venue) => form.venueIds.includes(venue.id)))
const selectedIndoorVenues = computed(() => selectedVenues.value.filter((venue) => venue.category === 'indoor'))
const selectedOutdoorVenues = computed(() => selectedVenues.value.filter((venue) => venue.category === 'outdoor'))
const repeatVenueName = computed(() => repeatVenueId.value ? getVenueName(repeatVenueId.value) : '')
const canAddContact = computed(() => {
  const first = form.businessContacts[0]
  return Boolean(first?.name.trim() && first.phone.trim() && form.businessContacts.every(isContactComplete))
})
const hasBusinessContact = computed(() => form.businessContacts.some(isContactComplete))
const isEditMode = computed(() => form.applicationId.trim().length > 0)
const venueDateSnapshots = reactive<Record<string, VenueApplicationDates>>({})
const minSelectableDate = computed(() => '1900-01-01')

function toArray<T>(value: MaybeArray<T>): T[] {
  if (Array.isArray(value)) return value
  return value == null ? [] : [value]
}

const attachmentFileIds = computed(() => form.attachmentFiles
  .map((file) => file.id)
  .filter((id): id is string => Boolean(id)))
const activeFilterCount = computed(() => {
  return Number(Boolean(filters.keyword.trim()))
    + filters.venueIds.length
    + Number(Boolean(filters.moveInStart))
    + Number(Boolean(filters.moveInEnd))
    + Number(Boolean(filters.activityStart))
    + Number(Boolean(filters.activityEnd))
    + Number(Boolean(filters.moveOutStart))
    + Number(Boolean(filters.moveOutEnd))
})
function getApprovedTime(item: ApprovedApplicationItem) {
  return item.businessVerifiedAt || item.updatedAt || ''
}

function dateOnly(value?: string | null) {
  return value ? value.slice(0, 10) : ''
}

type VerifyDateFilterKey = 'moveInStart' | 'moveInEnd' | 'activityStart' | 'activityEnd' | 'moveOutStart' | 'moveOutEnd'

function displayText(value?: string | null) {
  return value?.trim() || '—'
}

function formatDisplayDate(value?: string | null) {
  const date = dateOnly(value)
  return date ? date.replaceAll('-', '/') : '—'
}

function formatDateRange(range: DateRange) {
  const start = formatDisplayDate(range.start)
  const end = formatDisplayDate(range.end)
  return start === end ? start : `${start}－${end}`
}

function formatFileSize(bytes?: number) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function isPdfAttachment(file: FileInfo) {
  return file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

function toTimestamp(value?: string | null) {
  if (!value) return 0
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? 0 : time
}

function getVenueName(venueId: string) {
  return VENUES.find((venue) => venue.id === venueId)?.name ?? venueId
}

function getItemVenueDates(item: ApprovedApplicationItem): VenueApplicationDates[] {
  const basicInfo = item.basicInfo
  const existing = toArray(basicInfo?.venueApplicationDates)
  if (existing.length > 0) {
    return existing.map((dates) => cloneVenueDates({
      ...dates,
      venueName: dates.venueName || getVenueName(dates.venueId),
    }))
  }

  return (basicInfo?.venueIds ?? []).map((venueId) => legacyDatesForVenue(basicInfo, venueId, getVenueName(venueId)))
}

function rangeOverlapsFilter(range: DateRange, filterStart: string, filterEnd: string) {
  if (!filterStart && !filterEnd) return true
  if (!range.start || !range.end) return false
  if (filterStart && range.end < filterStart) return false
  if (filterEnd && range.start > filterEnd) return false
  return true
}

function itemMatchesVenueAndStageFilters(item: ApprovedApplicationItem) {
  let venueDates = getItemVenueDates(item)

  if (filters.venueIds.length > 0) {
    venueDates = venueDates.filter((dates) => filters.venueIds.includes(dates.venueId))
  }

  if (venueDates.length === 0) return false

  return venueDates.some((dates) => {
    return rangeOverlapsFilter(dates.moveIn, filters.moveInStart, filters.moveInEnd)
      && rangeOverlapsFilter(dates.activity, filters.activityStart, filters.activityEnd)
      && rangeOverlapsFilter(dates.moveOut, filters.moveOutStart, filters.moveOutEnd)
  })
}

const approvedApplications = computed(() => {
  const keyword = filters.keyword.trim().toLowerCase()

  return [...(approvedRaw.value ?? [])]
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
      return itemMatchesVenueAndStageFilters(item)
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
  const venueDates = toArray(item.basicInfo?.venueApplicationDates)
  if (venueDates.length > 1) return `${venueDates.length} 個場地獨立設定`
  if (venueDates.length === 1) {
    const dates = venueDates[0].activity
    if (dates.start && dates.end) return `${dates.start} ~ ${dates.end}`
  }

  const start = item.basicInfo?.activityStartDate
  const end = item.basicInfo?.activityEndDate
  if (start && end) return `${start} ~ ${end}`
  if (start) return `${start} ~`
  if (end) return `~ ${end}`
  return '-'
}

function emptyVenueDates(venueId: string, venueName = ''): VenueApplicationDates {
  return {
    clientKey: createVenueDateClientKey(),
    venueId,
    venueName,
    moveIn: { start: '', end: '' },
    activity: { start: '', end: '' },
    moveOut: { start: '', end: '' },
    other: '',
  }
}

function createVenueDateClientKey() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

function ensureVenueDateClientKey(dates: VenueApplicationDates): VenueApplicationDates {
  if (dates.clientKey) return dates
  dates.clientKey = createVenueDateClientKey()
  return dates
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const target = new Date(Date.UTC(year, month - 1, day))
  target.setUTCDate(target.getUTCDate() + days)
  return target.toISOString().slice(0, 10)
}

function getVenueStageLimits(dates: VenueApplicationDates, stage: VenueDateStage): DateRangeLimits {
  if (stage === 'moveIn') {
    return {
      startMin: minSelectableDate.value,
      startMax: dates.activity.start || undefined,
      endMin: minSelectableDate.value,
      endMax: dates.activity.start || undefined,
    }
  }

  if (stage === 'activity') {
    return {
      startMin: dates.moveIn.end || minSelectableDate.value,
      startMax: dates.moveOut.start || undefined,
      endMin: dates.moveIn.end || minSelectableDate.value,
      endMax: dates.moveOut.start || undefined,
    }
  }

  return {
    startMin: dates.activity.end || minSelectableDate.value,
    endMin: dates.activity.end || minSelectableDate.value,
  }
}

function updateVenueDateRange(venueId: string, index: number, stage: VenueDateStage, range: DateRange) {
  const dates = form.venueApplicationDates[venueId]?.[index]
  if (!dates) return
  dates[stage] = { ...range }
}

function cloneVenueDates(dates: VenueApplicationDates): VenueApplicationDates {
  return {
    clientKey: dates.clientKey ?? createVenueDateClientKey(),
    venueId: dates.venueId,
    venueName: dates.venueName,
    moveIn: { start: dateOnly(dates.moveIn?.start), end: dateOnly(dates.moveIn?.end) },
    activity: { start: dateOnly(dates.activity?.start), end: dateOnly(dates.activity?.end) },
    moveOut: { start: dateOnly(dates.moveOut?.start), end: dateOnly(dates.moveOut?.end) },
    other: dates.other ?? '',
  }
}

function toBusinessVerifyVenueDates(dates: VenueApplicationDates): BusinessVerifyVenueDates {
  return {
    venueId: dates.venueId,
    venueName: dates.venueName,
    moveIn: { ...dates.moveIn },
    activity: { ...dates.activity },
    moveOut: { ...dates.moveOut },
    other: dates.other ?? '',
  }
}

function isContactComplete(contact: BusinessContact) {
  return Boolean(contact.name.trim() && contact.phone.trim())
}

function isBusinessNumberValid(value: string) {
  return /^\d{8}$/.test(value)
}

function onBusinessNumberInput() {
  form.businessNumber = form.businessNumber.replace(/\D/g, '').slice(0, 8)
}

function normalizeVenueDates() {
  for (const venue of selectedVenues.value) {
    const entries = form.venueApplicationDates[venue.id]

    if (!Array.isArray(entries) || entries.length === 0) {
      form.venueApplicationDates[venue.id] = [emptyVenueDates(venue.id, venue.name)]
    } else {
      let changed = false
      const normalized = entries.map((dates) => {
        if (dates.clientKey && dates.venueName === venue.name) return dates
        changed = true
        return {
          ...dates,
          clientKey: dates.clientKey ?? createVenueDateClientKey(),
          venueName: venue.name,
        }
      })

      if (changed) {
        form.venueApplicationDates[venue.id] = normalized
      }
    }
  }

  for (const venueId of Object.keys(form.venueApplicationDates)) {
    if (!form.venueIds.includes(venueId)) {
      delete form.venueApplicationDates[venueId]
      delete venueDateSnapshots[venueId]
    }
  }
}

function getVenueDates(venueId: string) {
  return form.venueApplicationDates[venueId] ?? []
}

function getVenueDateEntry(venueId: string, index: number) {
  return form.venueApplicationDates[venueId]?.[index] ?? emptyVenueDates(venueId, getVenueName(venueId))
}

function venueDateSnapshotKey(venueId: string, index: number) {
  return `${venueId}:${index}`
}

function rememberVenueDateSnapshot(venueId: string, index: number) {
  const dates = form.venueApplicationDates[venueId]?.[index]
  if (dates) {
    venueDateSnapshots[venueDateSnapshotKey(venueId, index)] = cloneVenueDates(dates)
  }
}

function validateVenueDates(dates: VenueApplicationDates, requireComplete = true): string | null {
  const ranges = [
    { label: '進場', value: dates.moveIn },
    { label: '活動', value: dates.activity },
    { label: '撤場', value: dates.moveOut },
  ]

  for (const range of ranges) {
    if (!range.value.start || !range.value.end) {
      if (requireComplete) return `${dates.venueName}的${range.label}起訖日期需填妥`
      continue
    }
    if (range.value.start > range.value.end) {
      return `${dates.venueName}的${range.label}訖日不得早於起日`
    }
  }

  if (dates.activity.start && dates.moveIn.end && dates.activity.start < dates.moveIn.end) {
    return `${dates.venueName}的活動開始時間不得早於進場結束時間`
  }
  if (dates.moveOut.start && dates.activity.end && dates.moveOut.start < dates.activity.end) {
    return `${dates.venueName}的撤場開始時間不得早於活動結束時間`
  }

  return null
}

function clearVenueStage(venueId: string, index: number, stage: VenueDateStage) {
  const dates = form.venueApplicationDates[venueId]?.[index]
  if (!dates) return
  dates[stage].start = ''
  dates[stage].end = ''
  venueDateSnapshots[venueDateSnapshotKey(venueId, index)] = cloneVenueDates(dates)
}

function hasBlankDatesBetween(previousEnd: string, nextStart: string) {
  return Boolean(previousEnd && nextStart && nextStart > addDays(previousEnd, 1))
}

function clearAdjacentVenueStagesAfterSelection(venueId: string, index: number, stage: VenueDateStage): VenueDateStage[] {
  const dates = form.venueApplicationDates[venueId]?.[index]
  const snapshot = venueDateSnapshots[venueDateSnapshotKey(venueId, index)]
  if (!dates || !snapshot) return []

  const stagesToClear = new Set<VenueDateStage>()

  if (
    stage === 'moveIn'
    && snapshot.moveIn.end !== dates.moveIn.end
    && hasBlankDatesBetween(dates.moveIn.end, dates.activity.start)
  ) {
    stagesToClear.add('activity')
  }

  if (stage === 'activity') {
    if (
      snapshot.activity.start !== dates.activity.start
      && hasBlankDatesBetween(dates.moveIn.end, dates.activity.start)
    ) {
      stagesToClear.add('moveIn')
    }

    if (
      snapshot.activity.end !== dates.activity.end
      && hasBlankDatesBetween(dates.activity.end, dates.moveOut.start)
    ) {
      stagesToClear.add('moveOut')
    }
  }

  if (
    stage === 'moveOut'
    && snapshot.moveOut.start !== dates.moveOut.start
    && hasBlankDatesBetween(dates.activity.end, dates.moveOut.start)
  ) {
    stagesToClear.add('activity')
  }

  for (const stageToClear of stagesToClear) {
    dates[stageToClear].start = ''
    dates[stageToClear].end = ''
  }

  return [...stagesToClear]
}

function hasLocalVenueConflict(venueId: string, index: number, stage: VenueDateStage): boolean {
  const target = form.venueApplicationDates[venueId]?.[index]?.[stage]
  if (!target?.start || !target.end) return false

  return (form.venueApplicationDates[venueId] ?? []).some((dates, dateIndex) => {
    if (dateIndex === index) return false

    return (['moveIn', 'activity', 'moveOut'] as VenueDateStage[]).some((otherStage) => {
      const range = dates[otherStage]
      return Boolean(range.start && range.end && target.start <= range.end && range.start <= target.end)
    })
  })
}

async function checkVenueStageConflict(venueId: string, index: number, stage: VenueDateStage) {
  const dates = form.venueApplicationDates[venueId]?.[index]
  const range = dates?.[stage]
  if (!dates || !range?.start || !range?.end) return true

  if (hasLocalVenueConflict(venueId, index, stage)) {
    clearVenueStage(venueId, index, stage)
    notificationStore.add('warning', '場地時間衝突', '同一場地不同時段不可重疊', 7000)
    return false
  }

  const response = await $fetch<VenueConflictResponse>('/api/admin/business/venue-conflicts', {
    query: {
      venueId,
      start: range.start,
      end: range.end,
      applicationId: form.applicationId || undefined,
    },
  })

  if (!response.conflict) return true

  clearVenueStage(venueId, index, stage)
  notificationStore.add('warning', '場地時間衝突', response.message ?? '所選擇時間該場地已有安排', 7000)
  return false
}

async function validateVenueDateField(venueId: string, index: number, stage: VenueDateStage) {
  const dates = form.venueApplicationDates[venueId]?.[index]
  if (!dates) return true

  const message = validateVenueDates(dates, false)
  if (!message) {
    const clearedStages = clearAdjacentVenueStagesAfterSelection(venueId, index, stage)
    if (clearedStages.length > 0) {
      const stageLabels: Record<VenueDateStage, string> = {
        moveIn: '進場',
        activity: '活動',
        moveOut: '撤場',
      }
      const clearedLabels = clearedStages.map((clearedStage) => stageLabels[clearedStage]).join('、')
      notificationStore.add(
        'warning',
        `${clearedLabels}時間已清除`,
        `調整後與相鄰區段產生空白日期，請重新設定${clearedLabels}時間`,
        6000,
      )
    }
    venueDateSnapshots[venueDateSnapshotKey(venueId, index)] = cloneVenueDates(dates)
    return await checkVenueStageConflict(venueId, index, stage)
  }

  const snapshot = venueDateSnapshots[venueDateSnapshotKey(venueId, index)]
  if (snapshot) {
    form.venueApplicationDates[venueId][index] = cloneVenueDates(snapshot)
  }
  notificationStore.add('warning', '日期不可用', message, 5000)
  return false
}

const dateRangesValid = computed(() => {
  normalizeVenueDates()
  return selectedVenues.value.length > 0
    && selectedVenues.value.every((venue) => form.venueApplicationDates[venue.id].every((dates) => !validateVenueDates(dates)))
})

const canApprove = computed(() => {
  return Boolean(
    form.activityName.trim()
      && dateRangesValid.value
      && form.organizationName.trim()
      && isBusinessNumberValid(form.businessNumber)
      && hasBusinessContact.value
      && form.businessContacts.every(isContactComplete)
      && form.responsiblePerson.trim()
      && form.activityFormat.trim()
      && form.venueIds.length > 0,
  )
})

function getValidationMessages() {
  const messages: string[] = []

  if (!form.activityName.trim()) messages.push('活動名稱')
  if (!form.organizationName.trim()) messages.push('申請單位')
  if (!isBusinessNumberValid(form.businessNumber)) messages.push('統一編號八碼')
  if (!form.responsiblePerson.trim()) messages.push('負責人')
  if (!form.activityFormat.trim()) messages.push('活動說明')
  if (form.venueIds.length === 0) messages.push('租用範圍')

  normalizeVenueDates()
  for (const venue of selectedVenues.value) {
    for (const [index, dates] of form.venueApplicationDates[venue.id].entries()) {
      const message = validateVenueDates(dates)
      if (message) messages.push(`${venue.name}第 ${index + 1} 筆：${message}`)
    }
  }

  if (!hasBusinessContact.value) {
    messages.push('業務聯絡人至少一組')
  } else if (!form.businessContacts.every(isContactComplete)) {
    messages.push('請填完所有業務聯絡人姓名與電話')
  }

  return messages
}

function canAddVenueDateEntry(venueId: string): boolean {
  normalizeVenueDates()
  const entries = form.venueApplicationDates[venueId] ?? []
  const latest = entries[entries.length - 1]

  return Boolean(latest && !validateVenueDates(latest))
}

function addVenueDateEntry(venueId: string) {
  if (!canAddVenueDateEntry(venueId)) {
    notificationStore.add('warning', '尚不能新增', '請先填妥上一筆完整申請時間。', 5000)
    return
  }

  const venueName = getVenueName(venueId)
  const entry = emptyVenueDates(venueId, venueName)
  entry.other = ''
  form.venueApplicationDates[venueId] = [...form.venueApplicationDates[venueId], entry]
}

function removeVenueDateEntry(venueId: string, index: number) {
  const entries = form.venueApplicationDates[venueId]
  if (!entries || entries.length <= 1) return
  const other = entries[0]?.other ?? ''
  const nextEntries = entries.filter((_, entryIndex) => entryIndex !== index).map(ensureVenueDateClientKey)
  if (index === 0 && nextEntries[0]) {
    nextEntries[0].other = other
  }
  form.venueApplicationDates[venueId] = nextEntries
  rebuildVenueDateSnapshots(venueId)
}

function rebuildVenueDateSnapshots(venueId: string) {
  for (const key of Object.keys(venueDateSnapshots)) {
    if (key.startsWith(`${venueId}:`)) {
      delete venueDateSnapshots[key]
    }
  }
  form.venueApplicationDates[venueId]?.forEach((dates, entryIndex) => {
    venueDateSnapshots[venueDateSnapshotKey(venueId, entryIndex)] = cloneVenueDates(dates)
  })
}

async function repeatLatestVenueDateEntry(venueId: string) {
  if (!canAddVenueDateEntry(venueId)) {
    notificationStore.add('warning', '尚不能產生', '請先填妥最新一筆完整申請時間。', 5000)
    return
  }

  repeatVenueId.value = venueId
  repeatDays.value = '7'
  repeatDaysError.value = ''
  await nextTick()
  repeatDaysInput.value?.focus()
  repeatDaysInput.value?.select()
}

function closeRepeatVenueDateModal() {
  repeatVenueId.value = null
  repeatDaysError.value = ''
}

function confirmRepeatVenueDateEntry() {
  const venueId = repeatVenueId.value
  if (!venueId) return

  const daysText = String(repeatDays.value).trim()
  const days = Number(daysText)
  if (!/^\d+$/.test(daysText) || !Number.isSafeInteger(days) || days <= 0) {
    repeatDaysError.value = '請輸入大於 0 的整數天數。'
    return
  }

  if (!canAddVenueDateEntry(venueId)) {
    closeRepeatVenueDateModal()
    notificationStore.add('warning', '尚不能產生', '請先填妥最新一筆完整申請時間。', 5000)
    return
  }

  const entries = form.venueApplicationDates[venueId]
  const latest = entries[entries.length - 1]
  form.venueApplicationDates[venueId] = [...entries, {
    clientKey: createVenueDateClientKey(),
    venueId,
    venueName: latest.venueName || getVenueName(venueId),
    moveIn: {
      start: addDays(latest.moveIn.start, days),
      end: addDays(latest.moveIn.end, days),
    },
    activity: {
      start: addDays(latest.activity.start, days),
      end: addDays(latest.activity.end, days),
    },
    moveOut: {
      start: addDays(latest.moveOut.start, days),
      end: addDays(latest.moveOut.end, days),
    },
    other: '',
  }]
  closeRepeatVenueDateModal()
}

function addContact() {
  if (!canAddContact.value) return
  form.businessContacts.push({ name: '', phone: '' })
}

function toggleVenue(venueId: string) {
  if (form.venueIds.includes(venueId)) {
    form.venueIds = form.venueIds.filter((id) => id !== venueId)
    normalizeVenueDates()
    return
  }
  form.venueIds = [...form.venueIds, venueId]
  normalizeVenueDates()
}

function removeContact(index: number) {
  if (form.businessContacts.length === 1) {
    form.businessContacts[0] = { name: '', phone: '' }
    return
  }
  form.businessContacts.splice(index, 1)
}

function resetFilters() {
  filters.keyword = ''
  filters.venueIds = []
  filters.moveInStart = ''
  filters.moveInEnd = ''
  filters.activityStart = ''
  filters.activityEnd = ''
  filters.moveOutStart = ''
  filters.moveOutEnd = ''
}

function updateFilterRange(startKey: VerifyDateFilterKey, endKey: VerifyDateFilterKey, range: DateRange) {
  filters[startKey] = range.start
  filters[endKey] = range.end
}

function toggleFilterVenue(venueId: string) {
  if (filters.venueIds.includes(venueId)) {
    filters.venueIds = filters.venueIds.filter((id) => id !== venueId)
    return
  }
  filters.venueIds = [...filters.venueIds, venueId]
}

function legacyDatesForVenue(basicInfo: ApprovedApplicationItem['basicInfo'], venueId: string, venueName: string): VenueApplicationDates {
  return {
    venueId,
    venueName,
    moveIn: {
      start: basicInfo?.moveInStartDate ?? '',
      end: basicInfo?.moveInEndDate ?? '',
    },
    activity: {
      start: basicInfo?.activityStartDate ?? '',
      end: basicInfo?.activityEndDate ?? '',
    },
    moveOut: {
      start: basicInfo?.moveOutStartDate ?? '',
      end: basicInfo?.moveOutEndDate ?? '',
    },
    other: basicInfo?.elseDate ?? '',
  }
}

function fileInfoFromId(id: string): FileInfo {
  return {
    id,
    name: id,
    size: 0,
  }
}

async function resolveFileInfo(file: FileInfo) {
  if (!file.id) return file
  const metadata = await $fetch<FileInfo & { filename?: string }>(`/api/files/${file.id}`)
  return {
    ...file,
    ...metadata,
    name: metadata.name ?? metadata.filename ?? file.name,
  }
}

async function hydrateAttachmentFiles() {
  const hydrated = await Promise.all(form.attachmentFiles.map(async (file) => {
    if (!file.id || (file.url && file.mimeType)) return file
    try {
      return await resolveFileInfo(file)
    } catch {
      return file
    }
  }))
  form.attachmentFiles = hydrated
}

async function openPdfPreview(file: FileInfo) {
  pdfPreviewLoading.value = true
  try {
    const previewFile = await resolveFileInfo(file)

    if (previewFile.mimeType !== 'application/pdf' && !previewFile.name.toLowerCase().endsWith('.pdf')) {
      notificationStore.add('warning', '無法預覽 PDF', '此附件不是 PDF 檔案。', 5000)
      return
    }

    if (!previewFile.url) {
      notificationStore.add('warning', '無法預覽 PDF', '此附件缺少可瀏覽的檔案網址。', 5000)
      return
    }

    pdfPreview.value = {
      file: previewFile,
      url: previewFile.url,
    }
  } catch (error: any) {
    notificationStore.add('error', '無法預覽 PDF', error?.data?.message || '取得附件資訊失敗。', 5000)
  } finally {
    pdfPreviewLoading.value = false
  }
}

async function downloadAttachment(file: FileInfo) {
  try {
    const targetFile = await resolveFileInfo(file)
    const downloadUrl = targetFile.downloadUrl ?? targetFile.url

    if (!downloadUrl) {
      notificationStore.add('warning', '無法下載附件', '此附件缺少可下載的檔案網址。', 5000)
      return
    }

    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = targetFile.name
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    link.remove()
  } catch (error: any) {
    notificationStore.add('error', '無法下載附件', error?.data?.message || '取得附件資訊失敗。', 5000)
  }
}

function closePdfPreview() {
  pdfPreview.value = null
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
    form.responsiblePerson = application.applicant?.name ?? ''

    const contacts = toArray(basicInfo?.businessContacts)
      .map((contact) => ({
        name: contact.name ?? '',
        phone: contact.phone ?? '',
      }))
      .filter(isContactComplete)
    form.businessContacts = contacts.length > 0 ? contacts : [{ name: '', phone: '' }]

    form.venueApplicationDates = {}
    const venueApplicationDates = toArray(basicInfo?.venueApplicationDates)
    for (const venueId of form.venueIds) {
      const venue = VENUES.find((item) => item.id === venueId)
      const existing = venueApplicationDates.filter((item) => item.venueId === venueId)
      const dates = existing.length > 0
        ? existing.map((item) => cloneVenueDates({ ...item, venueName: venue?.name ?? item.venueName }))
        : [legacyDatesForVenue(basicInfo, venueId, venue?.name ?? venueId)]
      form.venueApplicationDates[venueId] = dates
      dates.forEach((item, index) => {
        venueDateSnapshots[venueDateSnapshotKey(venueId, index)] = cloneVenueDates(item)
      })
    }

    const attachmentFiles = toArray(basicInfo?.businessAttachmentFiles)
    const attachmentFileIds = toArray(basicInfo?.businessAttachmentFileIds)
    form.attachmentFiles = attachmentFiles.length
      ? [...attachmentFiles]
      : attachmentFileIds.map(fileInfoFromId)
    void hydrateAttachmentFiles()
  }
  showCreateForm.value = true
}

function closeCreateForm() {
  showCreateForm.value = false
}

function openEmptyForm() {
  if (!canManageActivityUnits.value) return
  resetForm()
  showCreateForm.value = true
}

function resetForm() {
  form.applicationId = ''
  form.activityName = ''
  form.organizationName = ''
  form.businessNumber = ''
  form.businessContacts = [{ name: '', phone: '' }]
  form.responsiblePerson = ''
  form.activityFormat = ''
  form.venueIds = []
  form.venueApplicationDates = {}
  form.attachmentFiles = []
  for (const venueId of Object.keys(venueDateSnapshots)) {
    delete venueDateSnapshots[venueId]
  }
}

async function approveApplication() {
  if (!canManageActivityUnits.value) return

  if (!canApprove.value) {
    notificationStore.add('warning', '無法送出', `請完成：${getValidationMessages().join('、')}`, 7000)
    return
  }

  submitting.value = true
  normalizeVenueDates()

  try {
    const venueApplicationDates = selectedVenues.value.flatMap((venue) =>
      form.venueApplicationDates[venue.id].map((dates) => toBusinessVerifyVenueDates(dates)),
    )
    const firstDates = venueApplicationDates[0]
    const payload: BusinessVerifyRequest = {
      activityName: form.activityName.trim(),
      venueApplicationDates,
      applicationDates: {
        moveIn: { ...firstDates.moveIn },
        activity: { ...firstDates.activity },
        moveOut: { ...firstDates.moveOut },
      },
      organizationName: form.organizationName.trim(),
      businessNumber: form.businessNumber.trim(),
      businessContacts: form.businessContacts.map((contact) => ({
        name: contact.name.trim(),
        phone: contact.phone.trim(),
      })),
      responsiblePerson: form.responsiblePerson.trim(),
      activityFormat: form.activityFormat.trim(),
      venueIds: [...form.venueIds],
      venueNames: selectedVenues.value.map((venue) => venue.name),
      attachmentFileIds: attachmentFileIds.value,
    }

    if (form.applicationId.trim()) payload.applicationId = form.applicationId.trim()

    const response = await $fetch<BusinessVerifyResponse>('/api/admin/business/verify', {
      method: 'POST',
      body: payload,
    })

    notificationStore.add('success', '活動單位已建檔', response?.message ?? '活動單位資料已儲存。')
    resetForm()
    closeCreateForm()
    await refreshApprovedList()
  } catch (error: any) {
    if (handleCaseClosureLockedError(error)) return

    notificationStore.add(
      'error',
      '送出失敗',
      error?.data?.message || '請稍後再試，或確認後端建檔 API 是否已開放。',
    )
  } finally {
    submitting.value = false
  }
}

function openDeleteConfirmation(application: ApprovedApplicationItem) {
  if (!canManageActivityUnits.value) return
  deleteTarget.value = application
}

function closeDeleteConfirmation() {
  if (deleting.value) return
  deleteTarget.value = null
}

async function deleteActivityUnit() {
  if (!deleteTarget.value || !canManageActivityUnits.value) return

  deleting.value = true
  const applicationId = deleteTarget.value.id

  try {
    const response = await $fetch<{ message?: string }>(`/api/admin/activity-units/${applicationId}`, {
      method: 'DELETE',
    })

    if (form.applicationId === applicationId) {
      resetForm()
      closeCreateForm()
    }

    deleteTarget.value = null
    notificationStore.add('success', '活動單位已刪除', response.message ?? '活動單位與相關資料已完全刪除。')
    await refreshApprovedList()
  } catch (error: any) {
    if (handleCaseClosureLockedError(error)) {
      deleteTarget.value = null
      return
    }

    notificationStore.add(
      'error',
      '刪除失敗',
      error?.data?.message ?? error?.message ?? '活動單位刪除失敗，請稍後再試。',
      7000,
    )
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="min-w-0 space-y-6">
    <div class="min-w-0">
      <h1 class="text-2xl font-bold text-gray-900">活動單位申請與查詢</h1>
      <p class="mt-1 text-sm text-gray-500">
        {{ canManageActivityUnits ? '查詢、新增及管理活動單位申請資料' : '查詢與檢視活動單位申請資料' }}
      </p>
    </div>

    <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div class="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          class="inline-flex min-w-0 items-center gap-2 text-left"
          :aria-expanded="filtersExpanded"
          @click="filtersExpanded = !filtersExpanded"
        >
          <LucideFilter class="h-5 w-5 shrink-0 text-teal-700" />
          <h2 class="text-lg font-semibold text-gray-900">篩選條件</h2>
          <span
            v-if="activeFilterCount"
            class="shrink-0 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700"
          >
            {{ activeFilterCount }}
          </span>
        </button>
        <button
          type="button"
          class="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
          @click="filtersExpanded = !filtersExpanded"
        >
          <LucideChevronDown class="h-4 w-4 transition-transform" :class="{ 'rotate-180': filtersExpanded }" />
          {{ filtersExpanded ? '收合' : '展開' }}
        </button>
      </div>

      <Transition name="expand">
        <div v-if="filtersExpanded" class="mt-4 space-y-4">
          <div class="space-y-4">
            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">關鍵字</span>
              <input
                v-model="filters.keyword"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="申請單位 / 活動名稱"
              />
            </label>

            <fieldset class="rounded-lg border border-gray-200 p-3">
              <legend class="px-1 text-sm font-medium text-gray-700">場地</legend>
              <div class="mt-2 grid max-h-40 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                <label
                  v-for="venue in VENUES"
                  :key="venue.id"
                  class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
                  :class="filters.venueIds.includes(venue.id)
                    ? 'border-teal-500 bg-teal-50 text-teal-700'
                    : 'border-gray-200 hover:border-gray-300'"
                >
                  <input
                    type="checkbox"
                    :value="venue.id"
                    :checked="filters.venueIds.includes(venue.id)"
                    class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                    @change="toggleFilterVenue(venue.id)"
                  />
                  {{ venue.name }}
                </label>
              </div>
            </fieldset>
          </div>

          <div class="grid gap-4 lg:grid-cols-3">
            <fieldset class="rounded-lg border border-gray-200 p-3">
              <legend class="px-1 text-sm font-medium text-gray-700">進場時間</legend>
              <DateRangePicker
                class="mt-2"
                :model-value="{ start: filters.moveInStart, end: filters.moveInEnd }"
                @update:model-value="updateFilterRange('moveInStart', 'moveInEnd', $event)"
              />
            </fieldset>

            <fieldset class="rounded-lg border border-gray-200 p-3">
              <legend class="px-1 text-sm font-medium text-gray-700">活動時間</legend>
              <DateRangePicker
                class="mt-2"
                :model-value="{ start: filters.activityStart, end: filters.activityEnd }"
                @update:model-value="updateFilterRange('activityStart', 'activityEnd', $event)"
              />
            </fieldset>

            <fieldset class="rounded-lg border border-gray-200 p-3">
              <legend class="px-1 text-sm font-medium text-gray-700">撤場時間</legend>
              <DateRangePicker
                class="mt-2"
                :model-value="{ start: filters.moveOutStart, end: filters.moveOutEnd }"
                @update:model-value="updateFilterRange('moveOutStart', 'moveOutEnd', $event)"
              />
            </fieldset>
          </div>

          <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              class="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
              @click="resetFilters"
            >
              <LucideEraser class="h-4 w-4" />
              清除篩選
            </button>
            <button
              type="button"
              class="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
              @click="refreshApprovedList"
            >
              <LucideRefreshCw class="h-4 w-4" :class="{ 'animate-spin': approvedStatus === 'pending' }" />
              重新整理
            </button>
            <button
              v-if="canManageActivityUnits"
              type="button"
              class="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              @click="openEmptyForm"
            >
              <LucidePlus class="h-4 w-4" />
              新增活動單位
            </button>
            <button
              v-if="canManageActivityUnits"
              type="button"
              class="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              :disabled="!showCreateForm"
              @click="closeCreateForm"
            >
              <LucideChevronsUp class="h-4 w-4" />
              收合表單
            </button>
          </div>
        </div>
      </Transition>
    </section>

    <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div class="mb-4 flex items-center gap-2">
        <LucideListChecks class="h-5 w-5 text-teal-700" />
        <h2 class="text-lg font-semibold text-gray-900">最新活動單位</h2>
      </div>

      <div v-if="approvedStatus === 'pending'" class="flex justify-center py-10">
        <LucideLoader2 class="h-7 w-7 animate-spin text-teal-700" />
      </div>

      <div
        v-else-if="approvedApplications.length === 0"
        class="rounded-lg border-2 border-dashed border-gray-200 py-10 text-center text-sm text-gray-500"
      >
        找不到符合條件的活動資料
      </div>

      <div v-else class="space-y-3 md:hidden">
        <article
          v-for="application in approvedApplications"
          :key="application.id"
          class="rounded-lg border border-gray-200 bg-white p-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h3 class="break-words text-sm font-semibold text-gray-900">
                {{ application.basicInfo?.activityName || '-' }}
              </h3>
              <p class="mt-1 break-words text-xs text-gray-500">
                {{ application.basicInfo?.organizationName || '-' }}
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <button
                type="button"
                class="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                @click="openCreateForm(application)"
              >
                <LucideSquarePen v-if="canManageActivityUnits" class="h-3.5 w-3.5" />
                <LucideEye v-else class="h-3.5 w-3.5" />
                {{ canManageActivityUnits ? '調整' : '查看' }}
              </button>
              <button
                v-if="canManageActivityUnits"
                type="button"
                class="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                @click="openDeleteConfirmation(application)"
              >
                <LucideTrash2 class="h-3.5 w-3.5" />
                刪除
              </button>
            </div>
          </div>
          <dl class="mt-3 grid gap-2 text-sm">
            <div>
              <dt class="text-xs text-gray-500">案件狀態</dt>
              <dd class="mt-0.5"><span :class="statusBadgeClass(application.status)">{{ statusLabels[application.status] ?? application.status }}</span></dd>
            </div>
            <div>
              <dt class="text-xs text-gray-500">建檔時間</dt>
              <dd class="mt-0.5 break-words text-gray-700">{{ formatDateTime(getApprovedTime(application)) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-gray-500">活動期間</dt>
              <dd class="mt-0.5 break-words text-gray-700">{{ formatPeriod(application) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-gray-500">帳號</dt>
              <dd class="mt-0.5 break-all text-gray-700">{{ application.applicant?.account || '-' }}</dd>
            </div>
          </dl>
        </article>
      </div>

      <div v-if="approvedApplications.length > 0" class="hidden overflow-x-auto rounded-lg border border-gray-200 md:block">
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">建檔時間</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">申請單位</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">活動名稱</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">案件狀態</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">活動期間</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">帳號</th>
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
                <span :class="statusBadgeClass(application.status)">{{ statusLabels[application.status] ?? application.status }}</span>
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                {{ formatPeriod(application) }}
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                {{ application.applicant?.account || '-' }}
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-right">
                <div class="inline-flex items-center gap-2">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  @click="openCreateForm(application)"
                >
                  <LucideSquarePen v-if="canManageActivityUnits" class="h-3.5 w-3.5" />
                  <LucideEye v-else class="h-3.5 w-3.5" />
                  {{ canManageActivityUnits ? '調整' : '查看' }}
                </button>
                <button
                  v-if="canManageActivityUnits"
                  type="button"
                  class="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                  @click="openDeleteConfirmation(application)"
                >
                  <LucideTrash2 class="h-3.5 w-3.5" />
                  刪除
                </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <Transition name="expand">
      <form v-if="showCreateForm" class="space-y-6" @submit.prevent="approveApplication">
        <template v-if="!canManageActivityUnits">
          <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div class="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div class="flex min-w-0 items-center gap-3">
                <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                  <LucideClipboardCheck class="h-5 w-5" />
                </span>
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <h2 class="text-lg font-semibold text-gray-900">活動單位資料</h2>
                    <span class="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700">唯讀</span>
                  </div>
                  <p class="mt-0.5 text-sm text-gray-500">檢視活動與申請單位的建檔資料</p>
                </div>
              </div>
              <button
                type="button"
                class="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
                @click="closeCreateForm"
              >
                <LucideX class="h-4 w-4" />
                收合
              </button>
            </div>

            <dl class="grid gap-x-8 gap-y-6 px-5 py-6 sm:grid-cols-2 lg:px-6">
              <div>
                <dt class="text-sm font-medium text-gray-500">案件狀態</dt>
                <dd class="mt-1"><span :class="statusBadgeClass(currentApplicationStatus)">{{ statusLabels[currentApplicationStatus] ?? (currentApplicationStatus || '—') }}</span></dd>
              </div>
              <div class="sm:col-span-2">
                <dt class="text-sm font-medium text-gray-500">活動名稱</dt>
                <dd class="mt-1 text-base font-semibold text-gray-900">{{ displayText(form.activityName) }}</dd>
              </div>
              <div>
                <dt class="text-sm font-medium text-gray-500">申請單位／公司</dt>
                <dd class="mt-1 break-words text-sm leading-6 text-gray-900">{{ displayText(form.organizationName) }}</dd>
              </div>
              <div>
                <dt class="text-sm font-medium text-gray-500">統一編號</dt>
                <dd class="mt-1 text-sm leading-6 text-gray-900">{{ displayText(form.businessNumber) }}</dd>
              </div>
              <div>
                <dt class="text-sm font-medium text-gray-500">負責人</dt>
                <dd class="mt-1 break-words text-sm leading-6 text-gray-900">{{ displayText(form.responsiblePerson) }}</dd>
              </div>
              <div>
                <dt class="text-sm font-medium text-gray-500">活動說明</dt>
                <dd class="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-gray-900">{{ displayText(form.activityFormat) }}</dd>
              </div>
            </dl>

            <div class="border-t border-gray-100 px-5 py-5 lg:px-6">
              <h3 class="text-sm font-semibold text-gray-900">租用範圍</h3>
              <div v-if="selectedVenues.length === 0" class="mt-3 text-sm text-gray-400">未選擇場地</div>
              <div v-else class="mt-4 grid gap-5 lg:grid-cols-2">
                <div v-if="selectedIndoorVenues.length > 0">
                  <p class="text-xs font-medium text-gray-500">室內場地</p>
                  <div class="mt-2 flex flex-wrap gap-2">
                    <span
                      v-for="venue in selectedIndoorVenues"
                      :key="venue.id"
                      class="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1.5 text-sm font-medium text-teal-800"
                    >
                      <LucideMapPin class="h-3.5 w-3.5" />
                      {{ venue.name }}
                    </span>
                  </div>
                </div>
                <div v-if="selectedOutdoorVenues.length > 0">
                  <p class="text-xs font-medium text-gray-500">室外場地</p>
                  <div class="mt-2 flex flex-wrap gap-2">
                    <span
                      v-for="venue in selectedOutdoorVenues"
                      :key="venue.id"
                      class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-800"
                    >
                      <LucideMapPin class="h-3.5 w-3.5" />
                      {{ venue.name }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div class="flex items-center gap-3 border-b border-gray-100 px-5 py-4 lg:px-6">
              <span class="inline-flex h-9 w-9 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                <LucideCalendarDays class="h-4.5 w-4.5" />
              </span>
              <div>
                <h2 class="font-semibold text-gray-900">申請時間</h2>
                <p class="mt-0.5 text-xs text-gray-500">依租用場地列出進場、活動及撤場日期</p>
              </div>
            </div>

            <div v-if="selectedVenues.length === 0" class="px-5 py-8 text-center text-sm text-gray-400">
              尚無場地使用時間
            </div>
            <div v-else class="divide-y divide-gray-100">
              <article v-for="venue in selectedVenues" :key="venue.id" class="px-5 py-5 lg:px-6">
                <div class="flex items-center gap-2">
                  <LucideMapPin class="h-4 w-4 text-teal-700" />
                  <h3 class="font-semibold text-gray-900">{{ venue.name }}</h3>
                </div>
                <div class="mt-4 space-y-3">
                  <div
                    v-for="(dateEntry, dateIndex) in getVenueDates(venue.id)"
                    :key="dateEntry.clientKey ?? `${venue.id}-${dateIndex}`"
                    class="rounded-lg bg-gray-50 px-4 py-4"
                  >
                    <div class="flex items-center gap-2 text-xs font-medium text-gray-500">
                      <span class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-teal-700 shadow-sm">
                        {{ dateIndex + 1 }}
                      </span>
                      使用時段
                    </div>
                    <dl class="mt-3 grid gap-4 sm:grid-cols-3">
                      <div>
                        <dt class="text-xs text-gray-500">進場</dt>
                        <dd class="mt-1 text-sm font-medium text-gray-900">{{ formatDateRange(dateEntry.moveIn) }}</dd>
                      </div>
                      <div>
                        <dt class="text-xs text-gray-500">活動</dt>
                        <dd class="mt-1 text-sm font-medium text-gray-900">{{ formatDateRange(dateEntry.activity) }}</dd>
                      </div>
                      <div>
                        <dt class="text-xs text-gray-500">撤場</dt>
                        <dd class="mt-1 text-sm font-medium text-gray-900">{{ formatDateRange(dateEntry.moveOut) }}</dd>
                      </div>
                    </dl>
                    <div v-if="dateEntry.other" class="mt-3 border-t border-gray-200 pt-3">
                      <p class="text-xs text-gray-500">其他說明</p>
                      <p class="mt-1 whitespace-pre-wrap break-words text-sm text-gray-800">{{ dateEntry.other }}</p>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </section>

          <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div class="flex items-center gap-3 border-b border-gray-100 px-5 py-4 lg:px-6">
              <span class="inline-flex h-9 w-9 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                <LucidePhone class="h-4.5 w-4.5" />
              </span>
              <div>
                <h2 class="font-semibold text-gray-900">聯絡資訊</h2>
                <p class="mt-0.5 text-xs text-gray-500">活動單位聯絡人與電話</p>
              </div>
            </div>
            <div class="grid gap-3 p-5 sm:grid-cols-2 lg:px-6">
              <article
                v-for="(contact, index) in form.businessContacts.filter(isContactComplete)"
                :key="`${contact.name}-${index}`"
                class="flex items-center gap-3 rounded-lg bg-gray-50 px-4 py-3"
              >
                <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-gray-500 shadow-sm">
                  <LucideUserRound class="h-4 w-4" />
                </span>
                <div class="min-w-0">
                  <p class="break-words text-sm font-medium text-gray-900">{{ contact.name }}</p>
                  <p class="mt-0.5 break-all text-sm text-gray-500">{{ contact.phone }}</p>
                </div>
              </article>
              <p v-if="!form.businessContacts.some(isContactComplete)" class="text-sm text-gray-400">未提供聯絡資訊</p>
            </div>
          </section>

          <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div class="flex items-center gap-3 border-b border-gray-100 px-5 py-4 lg:px-6">
              <span class="inline-flex h-9 w-9 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                <LucidePaperclip class="h-4.5 w-4.5" />
              </span>
              <div>
                <h2 class="font-semibold text-gray-900">附件</h2>
                <p class="mt-0.5 text-xs text-gray-500">活動單位申請時提供的相關檔案</p>
              </div>
            </div>
            <div v-if="form.attachmentFiles.length === 0" class="px-5 py-8 text-center text-sm text-gray-400">
              未提供附件
            </div>
            <ul v-else class="divide-y divide-gray-100">
              <li
                v-for="file in form.attachmentFiles"
                :key="file.id || file.name"
                class="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-6"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-50 text-gray-500">
                    <LucideFileText class="h-5 w-5" />
                  </span>
                  <div class="min-w-0">
                    <p class="break-words text-sm font-medium text-gray-900">{{ file.name }}</p>
                    <p v-if="formatFileSize(file.size)" class="mt-0.5 text-xs text-gray-400">{{ formatFileSize(file.size) }}</p>
                  </div>
                </div>
                <div class="flex shrink-0 gap-2">
                  <button
                    v-if="isPdfAttachment(file)"
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    @click="openPdfPreview(file)"
                  >
                    <LucideEye class="h-3.5 w-3.5" />
                    預覽
                  </button>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    @click="downloadAttachment(file)"
                  >
                    <LucideDownload class="h-3.5 w-3.5" />
                    下載
                  </button>
                </div>
              </li>
            </ul>
          </section>
        </template>

        <fieldset v-else class="space-y-6">
        <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="mb-5 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex min-w-0 items-center gap-2">
              <LucideClipboardCheck class="h-5 w-5 text-teal-700" />
              <h2 class="text-lg font-semibold text-gray-900">{{ isEditMode ? '活動單位資料' : '新增活動單位' }}</h2>
            </div>
            <button
              type="button"
              class="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:w-auto"
              @click="closeCreateForm"
            >
              <LucideX class="h-4 w-4" />
              收合
            </button>
          </div>

          <div class="grid gap-5 sm:grid-cols-2">
            <div v-if="isEditMode" class="sm:col-span-2">
              <span class="mb-1 block text-sm font-medium text-gray-700">案件狀態</span>
              <span :class="statusBadgeClass(currentApplicationStatus)">{{ statusLabels[currentApplicationStatus] ?? (currentApplicationStatus || '—') }}</span>
            </div>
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
              <span class="mb-1 block text-sm font-medium text-gray-700">統一編號 <span class="text-red-500">*</span></span>
              <input
                v-model="form.businessNumber"
                type="text"
                inputmode="numeric"
                maxlength="8"
                pattern="\d{8}"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入八碼統一編號"
                @input="onBusinessNumberInput"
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
              <span class="mb-1 block text-sm font-medium text-gray-700">活動說明 <span class="text-red-500">*</span></span>
              <input
                v-model="form.activityFormat"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入活動說明"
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

          <div v-if="selectedVenues.length === 0" class="rounded-lg border-2 border-dashed border-gray-200 py-8 text-center text-sm text-gray-500">
            請先選擇租用範圍
          </div>

          <div v-else class="space-y-5">
            <section
              v-for="venue in selectedVenues"
              :key="venue.id"
              class="rounded-lg border border-gray-200"
            >
              <div class="flex flex-col gap-3 border-b border-gray-100 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
                <div class="min-w-0">
                  <h3 class="text-base font-semibold text-gray-900">{{ venue.name }}</h3>
                  <p class="mt-1 text-xs text-gray-500">同一場地可建立多筆使用時段；新增前請先填妥最新一筆。</p>
                </div>
                <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap lg:justify-end">
                  <button
                    type="button"
                    class="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 sm:w-auto"
                    :disabled="!canAddVenueDateEntry(venue.id)"
                    @click="addVenueDateEntry(venue.id)"
                  >
                    <LucidePlus class="h-4 w-4" />
                    新增時段
                  </button>
                  <button
                    type="button"
                    class="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 sm:w-auto"
                    :disabled="!canAddVenueDateEntry(venue.id)"
                    @click="repeatLatestVenueDateEntry(venue.id)"
                  >
                    <LucideCopyPlus class="h-4 w-4" />
                    往後延天數產生
                  </button>
                </div>
              </div>

              <div class="space-y-4 p-4">
                <div
                  v-for="(dateEntry, dateIndex) in getVenueDates(venue.id)"
                  :key="dateEntry.clientKey ?? `${venue.id}-${dateIndex}`"
                  class="rounded-lg border border-gray-200 bg-white"
                >
                  <div class="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
                    <div class="flex items-center gap-2">
                      <span class="inline-flex h-6 w-6 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-700">
                        {{ dateIndex + 1 }}
                      </span>
                      <h4 class="text-sm font-semibold text-gray-800">使用時段</h4>
                    </div>
                    <button
                      v-if="getVenueDates(venue.id).length > 1"
                      type="button"
                      class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                      @click="removeVenueDateEntry(venue.id, dateIndex)"
                    >
                      <LucideTrash2 class="h-3.5 w-3.5" />
                      移除
                    </button>
                  </div>

                  <p class="px-4 pt-4 text-xs text-gray-500">
                    活動日期不得早於進場結束日，撤場日期不得早於活動結束日；選擇或調整區間而產生空白日期時，受影響的相鄰區段會自動清除。
                  </p>

                  <div class="grid gap-4 p-4 xl:grid-cols-3">
                    <div class="rounded-lg bg-gray-50 p-3">
                      <h5 class="mb-3 text-sm font-medium text-gray-700">進場 <span class="text-red-500">*</span></h5>
                      <DateRangePicker
                        :model-value="dateEntry.moveIn"
                        v-bind="getVenueStageLimits(dateEntry, 'moveIn')"
                        required
                        @update:model-value="updateVenueDateRange(venue.id, dateIndex, 'moveIn', $event)"
                        @focus="rememberVenueDateSnapshot(venue.id, dateIndex)"
                        @change="validateVenueDateField(venue.id, dateIndex, 'moveIn')"
                      />
                    </div>

                    <div class="rounded-lg bg-gray-50 p-3">
                      <h5 class="mb-3 text-sm font-medium text-gray-700">活動 <span class="text-red-500">*</span></h5>
                      <DateRangePicker
                        :model-value="dateEntry.activity"
                        v-bind="getVenueStageLimits(dateEntry, 'activity')"
                        required
                        @update:model-value="updateVenueDateRange(venue.id, dateIndex, 'activity', $event)"
                        @focus="rememberVenueDateSnapshot(venue.id, dateIndex)"
                        @change="validateVenueDateField(venue.id, dateIndex, 'activity')"
                      />
                    </div>

                    <div class="rounded-lg bg-gray-50 p-3">
                      <h5 class="mb-3 text-sm font-medium text-gray-700">撤場 <span class="text-red-500">*</span></h5>
                      <DateRangePicker
                        :model-value="dateEntry.moveOut"
                        v-bind="getVenueStageLimits(dateEntry, 'moveOut')"
                        required
                        @update:model-value="updateVenueDateRange(venue.id, dateIndex, 'moveOut', $event)"
                        @focus="rememberVenueDateSnapshot(venue.id, dateIndex)"
                        @change="validateVenueDateField(venue.id, dateIndex, 'moveOut')"
                      />
                    </div>
                  </div>
                </div>

                <label class="block">
                  <span class="mb-1 block text-sm font-medium text-gray-700">其他</span>
                  <textarea
                    v-model="getVenueDates(venue.id)[0].other"
                    rows="4"
                    class="min-h-28 resize-y w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    :placeholder="`請輸入${venue.name}其他時間說明`"
                  ></textarea>
                </label>
              </div>
            </section>
          </div>
        </section>

        <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="mb-5 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex min-w-0 items-center gap-2">
              <LucidePhone class="h-5 w-5 text-teal-700" />
              <h2 class="text-lg font-semibold text-gray-900">連絡電話 <span class="text-red-500">*</span></h2>
            </div>
            <button
              type="button"
              class="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 sm:w-auto"
              :disabled="!canAddContact"
              :title="canAddContact ? '新增聯絡人' : '請先填完目前聯絡人姓名與電話'"
              @click="addContact"
            >
              <LucidePlus class="h-4 w-4" />
              新增
            </button>
          </div>

          <div class="space-y-3">
            <div
              v-for="(_, index) in form.businessContacts"
              :key="index"
              class="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end"
            >
              <label class="block">
                <span class="mb-1 block text-sm font-medium text-gray-700">姓名 <span class="text-red-500">*</span></span>
                <input
                  v-model="form.businessContacts[index].name"
                  type="text"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  :placeholder="`請輸入姓名 ${index + 1}`"
                />
              </label>
              <label class="block">
                <span class="mb-1 block text-sm font-medium text-gray-700">電話 <span class="text-red-500">*</span></span>
                <input
                  v-model="form.businessContacts[index].phone"
                  type="text"
                  inputmode="tel"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  :placeholder="`請輸入電話 ${index + 1}`"
                />
              </label>
              <button
                type="button"
                class="inline-flex h-10 items-center justify-center rounded-lg border border-gray-300 px-3 text-gray-500 hover:bg-gray-50 hover:text-red-600"
                title="移除聯絡人"
                @click="removeContact(index)"
              >
                <LucideTrash2 class="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="mb-5 flex items-center gap-2">
            <LucidePaperclip class="h-5 w-5 text-teal-700" />
            <h2 class="text-lg font-semibold text-gray-900">附件上傳</h2>
          </div>

          <FileUpload
            v-model="form.attachmentFiles"
            multiple
            accept=".pdf,.jpg,.jpeg,.png"
            :max-size="25 * 1024 * 1024"
            label="拖放附件至此，或"
            @preview="openPdfPreview"
            @download="downloadAttachment"
          />
        </section>

        <div v-if="canManageActivityUnits" class="flex flex-col-reverse gap-3 border-t border-gray-200 pt-6 sm:flex-row sm:justify-end">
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
            {{ isEditMode ? '修改資料' : '建立活動單位' }}
          </button>
        </div>
        </fieldset>
      </form>
    </Transition>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="deleteTarget"
          class="fixed inset-0 z-[80] flex items-center justify-center bg-gray-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-activity-unit-title"
          @click.self="closeDeleteConfirmation"
          @keydown.esc="closeDeleteConfirmation"
        >
          <div class="modal-panel w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl">
            <div class="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
              <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <LucideTrash2 class="h-5 w-5" />
              </span>
              <div class="min-w-0">
                <h2 id="delete-activity-unit-title" class="text-lg font-semibold text-gray-900">刪除活動單位</h2>
                <p class="truncate text-sm text-gray-500">
                  {{ deleteTarget.basicInfo?.organizationName || deleteTarget.basicInfo?.activityName || `申請案 #${deleteTarget.id}` }}
                </p>
              </div>
            </div>

            <div class="space-y-3 px-5 py-5 text-sm leading-6 text-gray-600">
              <p>刪除後，這筆活動單位申請的所有表單、場務紀錄、附件及簽章都會完全清除。</p>
              <p class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-medium text-red-700">
                此操作無法復原，確定要繼續嗎？
              </p>
            </div>

            <div class="flex justify-end gap-2 border-t border-gray-100 bg-gray-50 px-5 py-4">
              <button
                type="button"
                class="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                :disabled="deleting"
                @click="closeDeleteConfirmation"
              >
                取消
              </button>
              <button
                type="button"
                class="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                :disabled="deleting"
                @click="deleteActivityUnit"
              >
                <LucideLoader2 v-if="deleting" class="h-4 w-4 animate-spin" />
                <LucideTrash2 v-else class="h-4 w-4" />
                確認刪除
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="repeatVenueId"
          class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="repeat-venue-date-title"
          @click.self="closeRepeatVenueDateModal"
          @keydown.esc="closeRepeatVenueDateModal"
        >
          <form
            class="modal-panel w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl"
            @submit.prevent="confirmRepeatVenueDateEntry"
          >
            <div class="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
              <div class="flex min-w-0 items-center gap-3">
                <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                  <LucideCopyPlus class="h-5 w-5" />
                </span>
                <div class="min-w-0">
                  <h2 id="repeat-venue-date-title" class="text-lg font-semibold text-gray-900">
                    往後延天數產生
                  </h2>
                  <p class="truncate text-sm text-gray-500">{{ repeatVenueName }}</p>
                </div>
              </div>
              <button
                type="button"
                class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                aria-label="關閉"
                @click="closeRepeatVenueDateModal"
              >
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="space-y-4 px-5 py-5">
              <p class="text-sm leading-6 text-gray-600">
                請輸入要將最新一筆使用時段往後延的天數。
              </p>

              <label class="block">
                <span class="mb-1.5 block text-sm font-medium text-gray-700">
                  往後延天數 <span class="text-red-500">*</span>
                </span>
                <div class="relative">
                  <input
                    ref="repeatDaysInput"
                    v-model="repeatDays"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    step="1"
                    required
                    class="w-full rounded-lg border px-3 py-2.5 pr-14 text-gray-900 outline-none transition focus:ring-2"
                    :class="repeatDaysError
                      ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                      : 'border-gray-300 focus:border-teal-600 focus:ring-teal-100'"
                    :aria-invalid="Boolean(repeatDaysError)"
                    aria-describedby="repeat-days-description"
                    @input="repeatDaysError = ''"
                  />
                  <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-gray-500">天</span>
                </div>
                <p
                  id="repeat-days-description"
                  class="mt-1.5 text-xs"
                  :class="repeatDaysError ? 'text-red-600' : 'text-gray-500'"
                >
                  {{ repeatDaysError || '進場、活動及撤場日期都會同步往後延。' }}
                </p>
              </label>

              <div class="rounded-lg border border-teal-100 bg-teal-50 px-4 py-3 text-sm leading-6 text-teal-800">
                確認後，將以最新一筆時間為基準，往後延
                <strong class="font-semibold">{{ repeatDays || '—' }}</strong>
                天產生新時段。
              </div>
            </div>

            <div class="flex justify-end gap-2 border-t border-gray-100 bg-gray-50 px-5 py-4">
              <button
                type="button"
                class="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                @click="closeRepeatVenueDateModal"
              >
                取消
              </button>
              <button
                type="submit"
                class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
              >
                <LucideCopyPlus class="h-4 w-4" />
                確認產生
              </button>
            </div>
          </form>
        </div>
      </Transition>
    </Teleport>

    <Transition name="modal-fade">
      <div
        v-if="pdfPreview || pdfPreviewLoading"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="closePdfPreview"
      >
        <div class="modal-panel flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg bg-white shadow-xl">
          <div class="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
            <div class="min-w-0">
              <h2 class="truncate text-base font-semibold text-gray-900">
                {{ pdfPreview?.file.name || 'PDF 預覽' }}
              </h2>
            </div>
            <div class="flex items-center gap-2">
              <a
                v-if="pdfPreview?.url"
                :href="pdfPreview.url"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <LucideExternalLink class="h-4 w-4" />
                另開
              </a>
              <a
                v-if="pdfPreview?.file.downloadUrl || pdfPreview?.url"
                :href="pdfPreview.file.downloadUrl ?? pdfPreview.url"
                :download="pdfPreview.file.name"
                class="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <LucideDownload class="h-4 w-4" />
                下載
              </a>
              <button
                type="button"
                class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-300 text-gray-500 hover:bg-gray-50 hover:text-gray-700"
                title="關閉"
                @click="closePdfPreview"
              >
                <LucideX class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div class="min-h-[65vh] bg-gray-100">
            <div v-if="pdfPreviewLoading" class="flex h-[65vh] items-center justify-center">
              <LucideLoader2 class="h-7 w-7 animate-spin text-teal-700" />
            </div>
            <iframe
              v-else-if="pdfPreview?.url"
              :src="pdfPreview.url"
              :title="pdfPreview.file.name"
              class="h-[75vh] w-full bg-white"
            />
          </div>
        </div>
      </div>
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

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
