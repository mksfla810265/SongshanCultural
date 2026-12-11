<script setup lang="ts">
import { OPERATIONS_ACTIVITY_SEARCH_API, type ActivitySearchPath } from '~~/shared/constants/activity-search'
import { formatActivityDateRange } from '~/utils/activityDateRange'
import { handleCaseClosureLockedError } from '~/utils/apiError'
import { doorAccessDayPeriodLabels, doorAccessPeriods, extraDoorAccessStageLabel, formatDoorAccessStageLabel, type DoorAccessApplicationPeriods } from '~/utils/doorAccess'
import { preparePrintAssets } from '~/utils/printAssets'

type SignatureKey = 'applicant' | 'venueAcceptance'
type ActualTimeField = 'actualEntryTime' | 'actualExitTime'

interface DoorAccessContact {
  name: string
  phone: string
}

interface DoorAccessActivity {
  id: string
  activityName: string | null
  organizationName: string | null
  coordinationMeetingAt: string | null
  contacts: DoorAccessContact[]
}

interface DoorAccessRow {
  id: string | null
  date: string
  weekday: string
  stages: string[]
  stageLabel: string
  isExtra: boolean
  scheduledEntryTime: string
  scheduledExitTime: string
  actualEntryDate: string | null
  actualExitDate: string | null
  actualEntryTime: string | null
  actualExitTime: string | null
  notEntered: boolean
  notEnteredReason: string | null
  signatures: Record<SignatureKey, string>
  signatureSaved: Record<SignatureKey, boolean>
  signatureSavedAt: Record<SignatureKey, string | null>
  bothSigned: boolean
  timeMismatch: boolean
  updatedAt: string | null
}

interface DoorAccessVenue {
  venueId: string
  venueName: string
  rows: DoorAccessRow[]
}

interface DoorAccessPayload {
  activity: DoorAccessActivity
  venues: DoorAccessVenue[]
}

interface TimeDraft {
  actualEntryDate: string
  actualExitDate: string
  actualEntryTime: string
  actualExitTime: string
}

interface SignatureRecord {
  venueName: string
  date: string
  label: string
  signature: string
  savedAt: string | null
}

const props = withDefaults(defineProps<{
  activityId: string
  date?: string
  basePath?: '/admin/operations' | '/admin/venue-ops' | '/admin/business'
  navigationBasePath?: ActivitySearchPath
  applicationPeriods?: DoorAccessApplicationPeriods
}>(), {
  date: '',
  basePath: '/admin/venue-ops',
})

const emit = defineEmits<{ close: [] }>()
const activitySearchReadOnly = useActivitySearchReadOnly()
const operationsSearch = useOperationsActivitySearch()
const readOnly = computed(() => activitySearchReadOnly.value || props.basePath !== '/admin/venue-ops')
const embedded = computed(() => props.basePath === '/admin/business')
const endpoint = computed(() => `/api${props.basePath}/activities/${encodeURIComponent(props.activityId)}/door-access`)
const { data, status, error: loadError, refresh } = useFetch<DoorAccessPayload>(computed(() => operationsSearch.value
  ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${encodeURIComponent(props.activityId)}/door-access`
  : endpoint.value))
const activityDetail = embedded.value ? undefined : useFetch<{ venueApplicationDates?: DoorAccessApplicationPeriods }>(
  computed(() => operationsSearch.value
    ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${encodeURIComponent(props.activityId)}`
    : `/api/admin/venue-ops/activities/${encodeURIComponent(props.activityId)}`),
  { pick: ['venueApplicationDates'] },
).data
const notificationStore = useNotificationStore()
const expandedVenueIds = ref<string[]>([])
const timeDrafts = reactive<Record<string, TimeDraft>>({})
const savingRowKey = ref<string | null>(null)
const signingKey = ref<string | null>(null)
const resettingEntry = ref(false)
const entryBusy = computed(() => !!savingRowKey.value || !!signingKey.value || resettingEntry.value)
const rowErrors = reactive<Record<string, string>>({})
const extraVenueId = ref<string | null>(null)
const extraSubmitting = ref(false)
const extraError = ref('')
const extraForm = reactive({
  date: '',
})
const pendingDelete = ref<{ venueId: string, row: DoorAccessRow } | null>(null)
const deletingEntryId = ref<string | null>(null)
const deleteError = ref('')
const signatureRecord = ref<SignatureRecord | null>(null)
const isPrinting = ref(false)
const selectedEntryKey = ref<{ venueId: string, date: string } | null>(null)
const entryCloseButton = ref<HTMLButtonElement | null>(null)
const actualTimeCard = ref<HTMLElement | null>(null)
const resetEntryDialog = ref<HTMLDialogElement | null>(null)
const resetEntryError = ref('')
const notEnteredDialog = ref<HTMLDialogElement | null>(null)
const notEnteredReason = ref('')
const notEnteredError = ref('')
const recentlyAddedRowKey = ref<string | null>(null)
let recentlyAddedTimer: ReturnType<typeof setTimeout> | null = null

const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'))
const minutes = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, '0'))
const actualTimeFields = [
  { time: 'actualEntryTime', date: 'actualEntryDate', label: '實際進場', shiftLabel: '往前一天', days: -1 },
  { time: 'actualExitTime', date: 'actualExitDate', label: '實際退場', shiftLabel: '往後一天', days: 1 },
] as const
const signatureUnits: Array<{ key: SignatureKey, label: string }> = [
  { key: 'applicant', label: '申請單位' },
  { key: 'venueAcceptance', label: '場地驗收' },
]

const backRoute = computed(() => ({
  path: `${props.navigationBasePath ?? props.basePath}/${props.activityId}`,
  query: props.date ? { date: props.date } : undefined,
}))
const activity = computed(() => data.value?.activity ?? null)
const venues = computed(() => data.value?.venues ?? [])
const rows = computed(() => venues.value.flatMap(venue => venue.rows))
const recordedRowCount = computed(() => rows.value.filter(row => row.notEntered || hasSavedTimes(row)).length)
const mismatchRowCount = computed(() => rows.value.filter(row => isOutsideScheduledTime(row)).length)
const applicationPeriods = computed(() => embedded.value ? props.applicationPeriods : activityDetail?.value?.venueApplicationDates)
const venuePeriods = computed(() => new Map(venues.value.map(venue => [
  venue.venueId,
  doorAccessPeriods(venue.venueId, venue.rows, applicationPeriods.value),
])))
const extraVenue = computed(() => venues.value.find(venue => venue.venueId === extraVenueId.value) ?? null)
const selectedVenue = computed(() => {
  const selected = selectedEntryKey.value
  return selected ? venues.value.find(venue => venue.venueId === selected.venueId) ?? null : null
})
const selectedRow = computed(() => {
  const selected = selectedEntryKey.value
  return selectedVenue.value?.rows.find(row => row.date === selected?.date) ?? null
})
const selectedDraft = computed(() => {
  const venue = selectedVenue.value
  const row = selectedRow.value
  return venue && row ? draftFor(venue.venueId, row) : null
})
const selectedTimeMismatch = computed(() => selectedRow.value && selectedDraft.value
  ? isOutsideScheduledTime(selectedRow.value, selectedDraft.value)
  : false)

watch(venues, (items) => {
  if (items.length > 0 && expandedVenueIds.value.length === 0) {
    expandedVenueIds.value = [items[0].venueId]
  }

  for (const venue of items) {
    for (const row of venue.rows) syncTimeDraft(venue.venueId, row)
  }
}, { immediate: true })

function rowKey(venueId: string, row: DoorAccessRow) {
  return `${venueId}:${row.date}`
}

function timeDraftFromRow(row: DoorAccessRow): TimeDraft {
  return {
    actualEntryDate: row.actualEntryDate || row.date,
    actualExitDate: row.actualExitDate || row.date,
    actualEntryTime: row.actualEntryTime || '',
    actualExitTime: row.actualExitTime || '',
  }
}

function syncTimeDraft(venueId: string, row: DoorAccessRow) {
  const key = rowKey(venueId, row)
  timeDrafts[key] ??= timeDraftFromRow(row)
}

function draftFor(venueId: string, row: DoorAccessRow) {
  const key = rowKey(venueId, row)
  syncTimeDraft(venueId, row)
  return timeDrafts[key]
}

function timePart(value: string, part: 'hour' | 'minute') {
  const [hour = '', minute = ''] = value.split(':')
  return part === 'hour' ? hour : minute
}

function setDraftTimePart(
  venueId: string,
  row: DoorAccessRow,
  field: ActualTimeField,
  part: 'hour' | 'minute',
  value: string,
) {
  const draft = draftFor(venueId, row)
  const currentHour = timePart(draft[field], 'hour') || '00'
  const currentMinute = timePart(draft[field], 'minute') || '00'
  draft[field] = part === 'hour'
    ? `${value}:${currentMinute}`
    : `${currentHour}:${value}`
}

function isVenueExpanded(venueId: string) {
  return expandedVenueIds.value.includes(venueId)
}

function toggleVenue(venueId: string) {
  expandedVenueIds.value = isVenueExpanded(venueId)
    ? expandedVenueIds.value.filter(id => id !== venueId)
    : [...expandedVenueIds.value, venueId]
}

function offsetDate(value: string, days: number) {
  const [year, month, date] = value.split('-').map(Number)
  const shifted = new Date(Date.UTC(year, month - 1, date + days))
  return [
    shifted.getUTCFullYear(),
    String(shifted.getUTCMonth() + 1).padStart(2, '0'),
    String(shifted.getUTCDate()).padStart(2, '0'),
  ].join('-')
}

function extraAllowedDates(venue: DoorAccessVenue) {
  const dates = venue.rows.map(row => row.date).sort()
  if (!dates.length) return []
  return [offsetDate(dates[0], -1), offsetDate(dates[dates.length - 1], 1)]
}

function entryRowDomId(venueId: string, date: string) {
  return `door-access-row-${venueId}-${date}`
}

function openEntryModal(venue: DoorAccessVenue, row: DoorAccessRow) {
  if (readOnly.value) return
  syncTimeDraft(venue.venueId, row)
  rowErrors[rowKey(venue.venueId, row)] = ''
  selectedEntryKey.value = { venueId: venue.venueId, date: row.date }
  nextTick(() => entryCloseButton.value?.focus())
}

function closeEntryModal() {
  if (entryBusy.value) return
  const entry = selectedEntryKey.value
  selectedEntryKey.value = null
  if (entry) nextTick(() => document.getElementById(entryRowDomId(entry.venueId, entry.date))?.focus())
}

function hasSavedTimes(row: DoorAccessRow) {
  return Boolean(!row.notEntered && row.actualEntryTime && row.actualExitTime)
}

function isOutsideScheduledTime(row: DoorAccessRow, draft?: TimeDraft) {
  const actualEntryTime = draft?.actualEntryTime ?? row.actualEntryTime
  const actualExitTime = draft?.actualExitTime ?? row.actualExitTime
  if (!actualEntryTime || !actualExitTime || (row.notEntered && !draft)) return false

  const actualEntryDate = draft?.actualEntryDate ?? row.actualEntryDate ?? row.date
  const actualExitDate = draft?.actualExitDate ?? row.actualExitDate ?? row.date
  return `${actualEntryDate} ${actualEntryTime}` < `${row.date} ${row.scheduledEntryTime}`
    || `${actualExitDate} ${actualExitTime}` > `${row.date} ${row.scheduledExitTime}`
}

function savedSignatureCount(row: DoorAccessRow) {
  return signatureUnits.filter(unit => row.signatureSaved[unit.key]).length
}

function signatureStatusLabel(row: DoorAccessRow) {
  const signedCount = savedSignatureCount(row)
  if (signedCount === signatureUnits.length) return '簽名已完成'
  if (signedCount > 0) return `簽名 ${signedCount}/${signatureUnits.length}`
  return row.notEntered || hasSavedTimes(row) ? '待簽名' : '尚未簽名'
}

function entryStatusLabel(row: DoorAccessRow) {
  if (row.notEntered) return `未進場，${signatureStatusLabel(row)}`
  if (!hasSavedTimes(row)) return `待填時間，${signatureStatusLabel(row)}`
  if (isOutsideScheduledTime(row)) return `實際時段與原申請不符，${signatureStatusLabel(row)}`
  return `時段符合，${signatureStatusLabel(row)}`
}

function actualTimeLabel(row: DoorAccessRow) {
  if (row.notEntered) return '—'
  if (!row.actualEntryTime && !row.actualExitTime) return '尚未登錄'
  const entryDate = row.actualEntryDate ?? row.date
  const exitDate = row.actualExitDate ?? row.date
  if (entryDate === row.date && exitDate === row.date) return `${row.actualEntryTime || '—'}–${row.actualExitTime || '—'}`

  const entry = row.actualEntryTime ? `${formatDate(entryDate)} ${row.actualEntryTime}` : '—'
  const exit = row.actualExitTime ? `${formatDate(exitDate)} ${row.actualExitTime}` : '—'
  return `${entry} － ${exit}`
}

function rowStageLabels(venueId: string, row: DoorAccessRow) {
  const periods = venuePeriods.value.get(venueId)
  const labels = !row.isExtra && periods ? doorAccessDayPeriodLabels(row.date, periods) : []
  return labels.length ? labels : [formatDoorAccessStageLabel(row.stageLabel)]
}

function isRowDirty(venueId: string, row: DoorAccessRow) {
  const draft = draftFor(venueId, row)
  const saved = timeDraftFromRow(row)
  return actualTimeFields.some(field => draft[field.date] !== saved[field.date] || draft[field.time] !== saved[field.time])
}

function canSign(venueId: string, row: DoorAccessRow) {
  return Boolean(
    !readOnly.value
    && row.id
    && (row.notEntered || (hasSavedTimes(row) && !isRowDirty(venueId, row))),
  )
}

function responseMessage(cause: unknown, fallback: string) {
  if (handleCaseClosureLockedError(cause)) return ''
  const failure = cause as any
  const validationErrors = failure?.data?.errors
  const firstValidationError = validationErrors && Object.values(validationErrors).flat()[0]
  return String(firstValidationError || failure?.data?.message || failure?.message || fallback)
}

function replaceRow(venueId: string, saved: DoorAccessRow, { keepTimeDraft = false } = {}) {
  const payload = data.value
  if (!payload) return
  const venue = payload.venues.find(item => item.venueId === venueId)
  if (!venue) return

  const existingIndex = venue.rows.findIndex(row => row.date === saved.date)
  const rows = existingIndex >= 0
    ? venue.rows.map((row, index) => index === existingIndex ? saved : row)
    : [...venue.rows, saved]
  rows.sort((left, right) => left.date.localeCompare(right.date))

  data.value = {
    ...payload,
    venues: payload.venues.map(item => item.venueId === venueId ? { ...item, rows } : item),
  }
  if (!keepTimeDraft) timeDrafts[rowKey(venueId, saved)] = timeDraftFromRow(saved)
}

function removeRow(venueId: string, row: DoorAccessRow) {
  const payload = data.value
  if (!payload) return

  data.value = {
    ...payload,
    venues: payload.venues.map(venue => venue.venueId === venueId
      ? { ...venue, rows: venue.rows.filter(item => item.id !== row.id) }
      : venue),
  }
}

function openNotEnteredDialog(row: DoorAccessRow) {
  if (entryBusy.value || row.bothSigned) return
  notEnteredReason.value = row.notEnteredReason ?? ''
  notEnteredError.value = ''
  notEnteredDialog.value?.showModal()
}

function closeNotEnteredDialog() {
  if (!savingRowKey.value) notEnteredDialog.value?.close()
}

async function saveRow(venue: DoorAccessVenue, row: DoorAccessRow, notEntered = false) {
  if (readOnly.value || entryBusy.value || row.bothSigned) return

  const key = rowKey(venue.venueId, row)
  const draft = draftFor(venue.venueId, row)
  savingRowKey.value = key
  rowErrors[key] = ''
  notEnteredError.value = ''

  try {
    const saved = await $fetch<DoorAccessRow>(
      `${endpoint.value}/venues/${encodeURIComponent(venue.venueId)}/entries/${row.date}`,
      {
        method: 'PUT',
        body: notEntered ? { notEntered, notEnteredReason: notEnteredReason.value.trim() || null } : { ...draft },
      },
    )
    replaceRow(venue.venueId, saved)
    if (notEntered) nextTick(closeNotEnteredDialog)
    notificationStore.add(
      'success',
      notEntered ? '未進場已儲存' : '實際時間已儲存',
      notEntered
        ? `${formatDate(saved.date)} 已登記為未進場。${saved.bothSigned ? '' : '請完成簽名確認。'}`
        : `${formatDate(saved.date)} 的實際進退場時間已更新。`,
      4000,
    )
  }
  catch (cause) {
    if (notEntered) notEnteredError.value = responseMessage(cause, '未進場儲存失敗')
    else rowErrors[key] = responseMessage(cause, '實際使用時間儲存失敗')
  }
  finally {
    savingRowKey.value = null
  }
}

function openResetEntryDialog(row: DoorAccessRow) {
  if (entryBusy.value || !row.id || !row.bothSigned) return
  resetEntryError.value = ''
  resetEntryDialog.value?.showModal()
}

function closeResetEntryDialog() {
  if (!resettingEntry.value) resetEntryDialog.value?.close()
}

async function resetEntry(venue: DoorAccessVenue, row: DoorAccessRow) {
  if (readOnly.value || entryBusy.value || !row.id || !row.bothSigned) return

  resettingEntry.value = true
  resetEntryError.value = ''
  try {
    const saved = await $fetch<DoorAccessRow>(`${endpoint.value}/entries/${encodeURIComponent(row.id)}/reset`, {
      method: 'POST',
    })
    replaceRow(venue.venueId, saved)
    rowErrors[rowKey(venue.venueId, saved)] = ''
    resetEntryDialog.value?.close()
    nextTick(() => actualTimeCard.value?.querySelector('select')?.focus())
    notificationStore.add('success', '紀錄已重置', `${formatDate(saved.date)} 的開關門紀錄可重新登錄。`, 4000)
  }
  catch (cause) {
    resetEntryError.value = responseMessage(cause, '重置紀錄失敗')
  }
  finally {
    resettingEntry.value = false
  }
}

async function saveSignature(venue: DoorAccessVenue, row: DoorAccessRow, key: SignatureKey, signature: string) {
  if (entryBusy.value || !row.id || row.signatureSaved[key] || !canSign(venue.venueId, row)) return
  const stateKey = `${row.id}:${key}`
  signingKey.value = stateKey
  rowErrors[rowKey(venue.venueId, row)] = ''

  try {
    const saved = await $fetch<DoorAccessRow>(`${endpoint.value}/entries/${row.id}/signature`, {
      method: 'POST',
      body: { key, signature, notEntered: row.notEntered },
    })
    replaceRow(venue.venueId, saved, { keepTimeDraft: saved.notEntered })
    const savedUnit = signatureUnits.find(unit => unit.key === key)
    const nextSignature = nextUnsignedSignature(saved)
    notificationStore.add(
      'success',
      nextSignature ? '簽名已儲存' : '雙方簽名已完成',
      nextSignature
        ? `「${savedUnit?.label || '簽名'}」已儲存，可繼續進行「${nextSignature.label}」簽名。`
        : `${formatDate(saved.date)} 的申請單位與場地驗收簽名皆已完成。`,
      4000,
    )
  }
  catch (cause) {
    rowErrors[rowKey(venue.venueId, row)] = responseMessage(cause, '簽名儲存失敗')
  }
  finally {
    signingKey.value = null
  }
}

function signatureSaving(row: DoorAccessRow, key: SignatureKey) {
  return Boolean(row.id && signingKey.value === `${row.id}:${key}`)
}

function nextUnsignedSignature(row: DoorAccessRow) {
  return signatureUnits.find(unit => !row.signatureSaved[unit.key]) ?? null
}

function openSignatureRecord(venue: DoorAccessVenue, row: DoorAccessRow, key: SignatureKey, label: string) {
  if (readOnly.value) return
  const signature = row.signatures[key]
  if (!row.signatureSaved[key] || !signature) return

  signatureRecord.value = {
    venueName: venue.venueName,
    date: row.date,
    label,
    signature,
    savedAt: row.signatureSavedAt[key],
  }
}

function closeSignatureRecord() {
  signatureRecord.value = null
}

function openExtraModal(venue: DoorAccessVenue) {
  if (readOnly.value) return

  extraVenueId.value = venue.venueId
  extraForm.date = ''
  extraError.value = ''
}

function closeExtraModal() {
  if (extraSubmitting.value) return
  extraVenueId.value = null
  extraError.value = ''
}

async function createExtraEntry() {
  if (readOnly.value) return

  const venue = extraVenue.value
  if (!venue || !extraForm.date) {
    extraError.value = `請選擇${extraDoorAccessStageLabel}日期`
    return
  }
  if (!extraAllowedDates(venue).includes(extraForm.date)) {
    extraError.value = '額外日期只能選擇目前活動日期的前一天或後一天'
    return
  }

  extraSubmitting.value = true
  extraError.value = ''
  try {
    const saved = await $fetch<DoorAccessRow>(
      `${endpoint.value}/venues/${encodeURIComponent(venue.venueId)}/extra-entries`,
      {
        method: 'POST',
        body: { date: extraForm.date },
      },
    )
    replaceRow(venue.venueId, saved)
    recentlyAddedRowKey.value = rowKey(venue.venueId, saved)
    extraForm.date = ''
    extraVenueId.value = null
    await nextTick()

    document.getElementById(entryRowDomId(venue.venueId, saved.date))?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
    if (recentlyAddedTimer) clearTimeout(recentlyAddedTimer)
    recentlyAddedTimer = setTimeout(() => {
      recentlyAddedRowKey.value = null
      recentlyAddedTimer = null
    }, 2500)
  }
  catch (cause) {
    extraError.value = responseMessage(cause, '新增額外日期失敗')
  }
  finally {
    extraSubmitting.value = false
  }
}

function requestDelete(venue: DoorAccessVenue, row: DoorAccessRow) {
  if (readOnly.value || !row.isExtra || !row.id) return
  pendingDelete.value = { venueId: venue.venueId, row }
  deleteError.value = ''
}

function closeDeleteModal() {
  if (deletingEntryId.value) return
  pendingDelete.value = null
  deleteError.value = ''
}

async function confirmDelete() {
  if (readOnly.value) return

  const pending = pendingDelete.value
  if (!pending?.row.id) return
  deletingEntryId.value = pending.row.id
  deleteError.value = ''

  try {
    await $fetch(`${endpoint.value}/entries/${pending.row.id}`, { method: 'DELETE' })
    removeRow(pending.venueId, pending.row)
    delete timeDrafts[rowKey(pending.venueId, pending.row)]
    if (selectedEntryKey.value?.venueId === pending.venueId && selectedEntryKey.value.date === pending.row.date) {
      selectedEntryKey.value = null
    }
    pendingDelete.value = null
  }
  catch (cause) {
    deleteError.value = responseMessage(cause, '刪除額外日期失敗')
  }
  finally {
    deletingEntryId.value = null
  }
}

function formatDate(value?: string | null) {
  return value ? value.slice(0, 10).replaceAll('-', '/') : '—'
}

function formatShortDate(value: string) {
  const [, month, day] = value.split('-')
  return `${Number(month)}-${Number(day)}`
}

function formatDateTime(value?: string | null) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value))
}

function contactNames() {
  const names = activity.value?.contacts.map(contact => contact.name).filter(Boolean) ?? []
  return names.join('、') || '—'
}

function contactPhones() {
  const phones = activity.value?.contacts.map(contact => contact.phone).filter(Boolean) ?? []
  return phones.join('、') || '—'
}

async function printSheets() {
  if (import.meta.server || readOnly.value || isPrinting.value) return

  isPrinting.value = true
  try {
    await nextTick()
    await preparePrintAssets(document.getElementById('door-access-print-area'))
    window.print()
  } finally {
    isPrinting.value = false
  }
}

onBeforeUnmount(() => {
  if (recentlyAddedTimer) clearTimeout(recentlyAddedTimer)
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <NuxtLink v-if="!embedded" :to="backRoute" class="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
          <LucideArrowLeft class="h-4 w-4" />
          {{ activitySearchReadOnly ? '返回活動詳情' : readOnly ? '返回維運詳情' : '返回場務詳情' }}
        </NuxtLink>
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <h1 class="text-xl font-bold text-gray-900">開關門紀錄</h1>
          <span v-if="readOnly" class="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600">唯讀</span>
        </div>
        <p class="mt-1 text-sm text-gray-500">
          {{ readOnly
            ? '檢視各場地實際進離場時間，以及申請單位與場地驗收簽章。'
            : '依場地與申請日期記錄實際進離場時間，完成申請單位及場地驗收簽章。' }}
        </p>
      </div>
      <button
        v-if="embedded"
        type="button"
        class="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
        @click="emit('close')"
      >
        <LucideX class="h-4 w-4" />
        收合紀錄
      </button>
      <button
        v-else-if="!readOnly && venues.length"
        type="button"
        :disabled="isPrinting"
        class="inline-flex items-center justify-center gap-2 rounded-lg border border-teal-700 bg-white px-3 py-2 text-sm font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50"
        @click="printSheets"
      >
        <LucidePrinter class="h-4 w-4" />
        列印場地使用時段表
      </button>
    </div>

    <div v-if="status === 'pending'" class="flex justify-center py-16">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="loadError" class="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
      <p>{{ responseMessage(loadError, '開關門資料載入失敗。') }}</p>
      <button type="button" class="mt-3 rounded-lg bg-red-700 px-4 py-2 font-medium text-white" @click="refresh()">重新載入</button>
    </div>

    <template v-else-if="activity">
      <section class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span class="text-xs text-gray-400">活動名稱</span>
            <p class="mt-1 text-sm font-semibold text-gray-800">{{ activity.activityName || '—' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">申請單位</span>
            <p class="mt-1 text-sm font-semibold text-gray-800">{{ activity.organizationName || '—' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">聯絡人</span>
            <p class="mt-1 text-sm font-semibold text-gray-800">{{ contactNames() }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">聯絡電話</span>
            <p class="mt-1 text-sm font-semibold text-gray-800">{{ contactPhones() }}</p>
          </div>
        </div>
        <dl v-if="readOnly" class="mt-4 grid grid-cols-3 gap-2 border-t border-gray-100 pt-3 text-sm">
          <div>
            <dt class="text-xs text-gray-500">申請日期數</dt>
            <dd class="mt-1 font-semibold text-gray-800">{{ rows.length }}</dd>
          </div>
          <div>
            <dt class="text-xs text-gray-500">已登錄</dt>
            <dd class="mt-1 font-semibold text-emerald-700">{{ recordedRowCount }}</dd>
          </div>
          <div>
            <dt class="text-xs text-gray-500">時間異常</dt>
            <dd class="mt-1 font-semibold" :class="mismatchRowCount ? 'text-red-600' : 'text-gray-800'">{{ mismatchRowCount }}</dd>
          </div>
        </dl>
      </section>

      <section v-if="venues.length" class="space-y-3">
        <article v-for="venue in venues" :key="venue.venueId" class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div class="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg px-1 py-1 text-left hover:bg-gray-50"
              :aria-expanded="isVenueExpanded(venue.venueId)"
              @click="toggleVenue(venue.venueId)"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-base font-bold text-gray-900">{{ venue.venueName }}</h2>
                  <span class="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700">{{ venue.rows.length }} 天</span>
                </div>
              </div>
              <LucideChevronDown class="h-5 w-5 shrink-0 text-gray-400 transition-transform" :class="isVenueExpanded(venue.venueId) ? 'rotate-180' : ''" />
            </button>
            <button
              v-if="!readOnly"
              type="button"
              class="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              @click="openExtraModal(venue)"
            >
              <LucideCalendarPlus class="h-4 w-4" />
              新增額外日期
            </button>
          </div>

          <div class="@container space-y-2 px-4 pb-3" aria-label="活動時間">
            <div
              v-for="period in venuePeriods.get(venue.venueId)"
              :key="period.number"
              :class="(venuePeriods.get(venue.venueId)?.length ?? 0) > 1 ? 'rounded-lg bg-gray-50 px-3 py-2.5' : ''"
            >
              <p v-if="(venuePeriods.get(venue.venueId)?.length ?? 0) > 1" class="mb-1.5 text-xs font-semibold text-gray-700">時段 {{ period.number }}</p>
              <dl class="grid grid-cols-1 gap-x-5 gap-y-1.5 text-sm @min-[42rem]:grid-cols-3">
                <div v-for="stage in period.stages" :key="stage.key" class="flex min-w-0 items-baseline gap-2">
                  <dt class="shrink-0 font-medium text-gray-500">{{ stage.label }}</dt>
                  <dd class="min-w-0 text-gray-700">
                    <span v-for="range in stage.ranges" :key="range.start" class="block">{{ formatActivityDateRange(range.start, range.end) }}</span>
                    <span v-if="stage.ranges.length === 0">—</span>
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div v-show="isVenueExpanded(venue.venueId)" class="border-t border-gray-100 p-4">
            <div class="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <div class="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/80 px-3 py-2.5">
                <div>
                  <h3 class="text-sm font-bold text-gray-800">活動日期</h3>
                  <p class="mt-0.5 text-xs text-gray-500">
                    {{ readOnly
                      ? '各日期的實際進離場時間與簽名進度呈現在下方。'
                      : '僅列出有活動或額外新增的日期，點選後開啟紀錄視窗。' }}
                  </p>
                </div>

                <p class="text-[11px] font-medium text-gray-500">每筆日期分別顯示時段與簽名進度</p>
              </div>

              <div class="divide-y divide-gray-100">
                <component
                  :is="readOnly ? 'div' : 'button'"
                  v-for="row in venue.rows"
                  :id="entryRowDomId(venue.venueId, row.date)"
                  :key="row.date"
                  :type="readOnly ? undefined : 'button'"
                  class="relative grid w-full min-w-0 gap-3 overflow-hidden px-3 py-3 text-left sm:grid-cols-[minmax(9rem,0.85fr)_minmax(8rem,0.8fr)] sm:items-center sm:px-4 lg:grid-cols-[minmax(9rem,0.85fr)_minmax(8rem,0.8fr)_minmax(15rem,1.35fr)_14rem]"
                  :class="[
                    isOutsideScheduledTime(row) ? 'bg-gradient-to-r from-rose-50/90 via-white to-amber-50/60' : 'bg-white',
                    readOnly ? '' : 'group transition hover:bg-teal-50/70 hover:from-rose-100/80 hover:to-amber-50',
                    recentlyAddedRowKey === rowKey(venue.venueId, row)
                      ? 'z-10 bg-teal-50 ring-2 ring-inset ring-teal-400'
                      : '',
                  ]"
                  :aria-label="readOnly ? undefined : `${formatDate(row.date)}，${entryStatusLabel(row)}，開啟開關門紀錄視窗`"
                  v-on="readOnly ? {} : { click: () => openEntryModal(venue, row) }"
                >
                  <span v-if="isOutsideScheduledTime(row)" class="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-rose-500 to-amber-400" />

                  <span class="flex min-w-0 items-center gap-3">
                    <span
                      class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      :class="isOutsideScheduledTime(row) ? 'bg-rose-100 text-rose-700' : 'bg-teal-50 text-teal-700'"
                    >
                      <LucideCalendarDays class="h-5 w-5" />
                    </span>
                    <span class="min-w-0">
                      <span class="block truncate text-sm font-bold text-gray-900">{{ formatDate(row.date) }}</span>
                      <span class="mt-0.5 block text-xs text-gray-500">星期{{ row.weekday }}</span>
                    </span>
                  </span>

                  <span class="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span v-for="label in rowStageLabels(venue.venueId, row)" :key="label" class="rounded-md px-2 py-1 text-xs font-semibold" :class="row.isExtra ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'">
                      {{ label }}
                    </span>
                    <span v-if="row.isExtra" class="rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700">額外日期</span>
                  </span>

                  <span class="grid min-w-0 grid-cols-2 gap-2">
                    <span class="min-w-0 rounded-lg bg-slate-50 px-2.5 py-2">
                      <span class="block text-[10px] font-semibold text-slate-400">原申請時段</span>
                      <span class="mt-0.5 block truncate text-xs font-bold text-slate-700">{{ row.scheduledEntryTime }}－{{ row.scheduledExitTime }}</span>
                    </span>
                    <span
                      class="min-w-0 rounded-lg px-2.5 py-2"
                      :class="isOutsideScheduledTime(row) ? 'bg-rose-100/80' : hasSavedTimes(row) ? 'bg-teal-50' : 'bg-gray-50'"
                    >
                      <span class="block text-[10px] font-semibold" :class="isOutsideScheduledTime(row) ? 'text-rose-500' : 'text-gray-400'">實際使用時段</span>
                      <span class="mt-0.5 block text-xs font-bold tabular-nums" :class="isOutsideScheduledTime(row) ? 'text-rose-700' : 'text-gray-700'">{{ actualTimeLabel(row) }}</span>
                    </span>
                  </span>

                  <span class="flex min-h-14 items-center justify-between gap-3 sm:justify-end">
                    <span class="grid min-h-14 flex-1 grid-rows-2 content-center justify-items-start gap-1 sm:justify-items-end">
                      <span
                        class="row-start-1 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold"
                        :class="row.notEntered ? 'bg-amber-100 text-amber-800' : !hasSavedTimes(row)
                          ? 'bg-gray-100 text-gray-600'
                          : isOutsideScheduledTime(row) ? 'bg-rose-100 text-rose-700' : 'bg-teal-50 text-teal-700'"
                      >
                        <span
                          class="h-2 w-2 rounded-full"
                          :class="row.notEntered ? 'bg-amber-500' : !hasSavedTimes(row) ? 'bg-gray-400' : isOutsideScheduledTime(row) ? 'bg-rose-500' : 'bg-teal-500'"
                        />
                        {{ row.notEntered ? '未進場' : !hasSavedTimes(row) ? '待填時間' : isOutsideScheduledTime(row) ? '實際時段與原申請不符' : '時段符合' }}
                      </span>
                      <span
                        class="row-start-2 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold"
                        :class="row.bothSigned
                          ? 'bg-emerald-100 text-emerald-700'
                          : savedSignatureCount(row) > 0 || row.notEntered || hasSavedTimes(row) ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'"
                      >
                        <LucideBadgeCheck v-if="row.bothSigned" class="h-3.5 w-3.5" />
                        <LucidePenLine v-else class="h-3.5 w-3.5" />
                        {{ signatureStatusLabel(row) }}
                      </span>
                    </span>
                    <LucideChevronRight v-if="!readOnly" class="h-5 w-5 shrink-0 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-600" />
                  </span>
                  <span v-if="row.notEntered && row.notEnteredReason" class="col-span-full whitespace-pre-wrap [overflow-wrap:anywhere] text-xs text-gray-700">
                    <span class="font-semibold">未進場原因</span> {{ row.notEnteredReason }}
                  </span>
                  <details v-if="readOnly && savedSignatureCount(row)" class="col-span-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
                    <summary class="w-fit cursor-pointer font-medium text-teal-700">查看簽章</summary>
                    <div class="mt-2 grid gap-3 sm:grid-cols-2">
                      <template v-for="unit in signatureUnits" :key="unit.key">
                        <div v-if="row.signatureSaved[unit.key] && row.signatures[unit.key]" class="min-w-0 rounded-md bg-gray-50 p-3">
                          <p class="text-xs font-semibold text-gray-700">{{ unit.label }}</p>
                          <p class="mt-1 text-xs text-gray-500">{{ formatDateTime(row.signatureSavedAt[unit.key]) }}</p>
                          <img :src="row.signatures[unit.key]" :alt="`${unit.label}簽名紀錄`" loading="lazy" class="mt-2 max-h-24 max-w-full object-contain" />
                        </div>
                      </template>
                    </div>
                  </details>
                </component>
              </div>

              <div class="border-t border-gray-100 bg-gray-50 px-3 py-2 text-xs text-gray-500">
                共 {{ venue.rows.length }} 個活動日期<span v-if="!readOnly">，點選任一列即可登錄時間、簽名或標記未進場。</span>
              </div>
            </div>
          </div>
        </article>
      </section>

      <p v-else class="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">此活動尚未設定申請場地。</p>
    </template>

    <Teleport v-if="!readOnly" to="body">
      <Transition name="door-access-modal">
        <div
          v-if="selectedVenue && selectedRow && selectedDraft"
          class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/60 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="door-access-entry-title"
          @click.self="closeEntryModal"
          @keydown.esc="closeEntryModal"
        >
          <div class="flex max-h-[calc(100vh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100vh-2rem)]">
            <div class="flex shrink-0 items-start justify-between gap-4 border-b border-gray-100 px-4 py-3.5 sm:px-5">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 id="door-access-entry-title" class="text-lg font-bold text-gray-900">{{ formatDate(selectedRow.date) }} 開關門紀錄</h2>
                  <span class="rounded-md px-2 py-1 text-xs font-semibold" :class="selectedRow.isExtra ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'">
                    {{ rowStageLabels(selectedVenue.venueId, selectedRow).join('；') }}
                  </span>
                </div>
                <p class="mt-1 truncate text-sm text-gray-500">{{ selectedVenue.venueName }}｜星期{{ selectedRow.weekday }}</p>
              </div>
              <button ref="entryCloseButton" type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="關閉開關門紀錄" @click="closeEntryModal">
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              <div class="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                <div class="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p class="text-xs font-semibold text-slate-500">原申請時段</p>
                  <p class="mt-1 text-sm font-bold text-slate-800">{{ formatDate(selectedRow.date) }}　{{ selectedRow.scheduledEntryTime }}－{{ selectedRow.scheduledExitTime }}</p>
                </div>
                <LucideArrowRight class="mx-auto hidden h-5 w-5 text-gray-300 sm:block" />
                <div
                  class="rounded-xl border p-3"
                  :class="selectedRow.notEntered ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : selectedTimeMismatch ? 'border-rose-200 bg-gradient-to-br from-rose-50 to-amber-50 text-rose-800'
                      : 'border-teal-200 bg-teal-50 text-teal-800'"
                >
                  <p class="text-xs font-semibold">實際使用時段</p>
                  <template v-if="selectedRow.notEntered">
                    <p class="mt-1 text-sm font-bold">未進場</p>
                    <p v-if="selectedRow.notEnteredReason" class="mt-1 whitespace-pre-wrap break-words text-sm">{{ selectedRow.notEnteredReason }}</p>
                  </template>
                  <div v-else class="mt-1 space-y-0.5 text-sm font-bold tabular-nums">
                    <p v-for="field in actualTimeFields" :key="field.time">
                      <span class="mr-2 text-xs font-medium">{{ field.label }}</span>
                      {{ selectedDraft[field.time] ? `${formatDate(selectedDraft[field.date])} ${selectedDraft[field.time]}` : '—' }}
                    </p>
                  </div>
                </div>
              </div>

              <section ref="actualTimeCard" class="mt-4 rounded-xl border border-gray-200 p-3 sm:p-4">
                <div class="mb-3 flex items-center gap-2">
                  <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700"><LucideClock3 class="h-4 w-4" /></span>
                  <div>
                    <h3 class="text-sm font-bold text-gray-800">登錄實際時間</h3>
                    <p class="text-xs text-gray-500">{{ selectedRow.bothSigned ? '紀錄已鎖定' : '時間以 5 分鐘為單位' }}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="重置紀錄"
                    title="重置紀錄"
                    :disabled="entryBusy || !selectedRow.bothSigned"
                    class="ml-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-40"
                    @click="openResetEntryDialog(selectedRow)"
                  >
                    <LucideRotateCcw class="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <fieldset class="grid gap-3 sm:grid-cols-2 disabled:opacity-60" :disabled="entryBusy || selectedRow.bothSigned">
                  <legend class="sr-only">實際進退場日期及時間</legend>
                  <div v-for="field in actualTimeFields" :key="field.time">
                    <div class="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span class="inline-flex items-center gap-2 whitespace-nowrap font-semibold">
                        <span class="text-gray-600">{{ field.label }}</span>
                        <time :datetime="selectedDraft[field.date]" class="tabular-nums text-gray-700">{{ formatDate(selectedDraft[field.date]) }}</time>
                      </span>
                      <button
                        type="button"
                        class="rounded px-1.5 py-1 font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50"
                        @click="selectedDraft[field.date] = offsetDate(selectedDraft[field.date], field.days)"
                      >{{ field.shiftLabel }}</button>
                      <button
                        v-if="selectedDraft[field.date] !== selectedRow.date"
                        type="button"
                        :aria-label="`${field.label}回至當日`"
                        class="rounded px-1.5 py-1 font-semibold text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                        @click="selectedDraft[field.date] = selectedRow.date"
                      >回至當日</button>
                    </div>
                    <div class="flex items-center gap-2">
                      <select
                        :aria-label="`${field.label}小時`"
                        :value="timePart(selectedDraft[field.time], 'hour')"
                        class="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        @change="setDraftTimePart(selectedVenue.venueId, selectedRow, field.time, 'hour', ($event.target as HTMLSelectElement).value)"
                      >
                        <option value="" disabled>時</option>
                        <option v-for="hour in hours" :key="hour" :value="hour">{{ hour }}</option>
                      </select>
                      <span class="font-bold text-gray-400">:</span>
                      <select
                        :aria-label="`${field.label}分鐘`"
                        :value="timePart(selectedDraft[field.time], 'minute')"
                        class="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        @change="setDraftTimePart(selectedVenue.venueId, selectedRow, field.time, 'minute', ($event.target as HTMLSelectElement).value)"
                      >
                        <option value="" disabled>分</option>
                        <option v-for="minute in minutes" :key="minute" :value="minute">{{ minute }}</option>
                      </select>
                    </div>
                  </div>
                </fieldset>

                <div class="mt-3 flex flex-wrap items-center justify-end gap-3">
                  <p v-if="rowErrors[rowKey(selectedVenue.venueId, selectedRow)]" role="alert" class="mr-auto rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                    {{ rowErrors[rowKey(selectedVenue.venueId, selectedRow)] }}
                  </p>
                  <button
                    type="button"
                    :disabled="entryBusy || selectedRow.bothSigned"
                    class="rounded-lg border border-amber-300 bg-white px-4 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-40"
                    @click="openNotEnteredDialog(selectedRow)"
                  >未進場</button>
                  <button
                    type="button"
                    :disabled="entryBusy || selectedRow.bothSigned || !selectedDraft.actualEntryTime || !selectedDraft.actualExitTime || !isRowDirty(selectedVenue.venueId, selectedRow)"
                    class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
                    @click="saveRow(selectedVenue, selectedRow)"
                  >
                    <LucideLoader2 v-if="savingRowKey === rowKey(selectedVenue.venueId, selectedRow)" class="h-4 w-4 animate-spin" />
                    儲存時間
                  </button>
                </div>
              </section>

              <section class="mt-4">
                <div class="mb-2 flex items-center justify-between gap-3">
                  <h3 class="text-sm font-bold text-gray-800">{{ selectedRow.notEntered ? '未進場簽名確認' : '簽名確認' }}</h3>
                  <p v-if="!selectedRow.notEntered && !canSign(selectedVenue.venueId, selectedRow)" class="text-xs text-gray-500">請先儲存完整時間</p>
                </div>
                <div class="grid gap-2 sm:grid-cols-2">
                  <div v-for="unit in signatureUnits" :key="unit.key" class="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-2.5">
                    <span
                      class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      :class="selectedRow.signatureSaved[unit.key] ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'"
                    >
                      <LucideBadgeCheck v-if="selectedRow.signatureSaved[unit.key]" class="h-4 w-4" />
                      <LucidePenLine v-else class="h-4 w-4" />
                    </span>
                    <div class="min-w-0 flex-1">
                      <p class="truncate text-sm font-semibold text-gray-800">{{ unit.label }}</p>
                      <p class="text-xs" :class="selectedRow.signatureSaved[unit.key] ? 'text-emerald-700' : 'text-gray-500'">
                        {{ selectedRow.signatureSaved[unit.key] ? '已完成簽名' : '尚未簽名' }}
                      </p>
                    </div>
                    <div class="w-24 shrink-0">
                      <SignaturePad
                        v-if="!selectedRow.signatureSaved[unit.key]"
                        :model-value="selectedRow.signatures[unit.key]"
                        :label="`${unit.label}簽名`"
                        compact
                        fluid
                        require-confirmation
                        :disabled="entryBusy || !canSign(selectedVenue.venueId, selectedRow)"
                        :saving="signatureSaving(selectedRow, unit.key)"
                        @save="saveSignature(selectedVenue, selectedRow, unit.key, $event)"
                      />
                      <button
                        v-else
                        type="button"
                        class="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 hover:border-emerald-300 hover:bg-emerald-100"
                        @click="openSignatureRecord(selectedVenue, selectedRow, unit.key, unit.label)"
                      >
                        <LucideEye class="h-4 w-4" />
                        檢視
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <div class="flex shrink-0 items-center justify-between gap-3 border-t border-gray-100 bg-gray-50 px-4 py-3 sm:px-5">
              <button
                v-if="selectedRow.isExtra"
                type="button"
                :disabled="entryBusy"
                class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                @click="requestDelete(selectedVenue, selectedRow)"
              >
                <LucideTrash2 class="h-4 w-4" />
                刪除此日期
              </button>
              <span v-else />
              <button type="button" class="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900" @click="closeEntryModal">關閉</button>
            </div>
          </div>
        </div>
      </Transition>

      <dialog
        ref="resetEntryDialog"
        aria-labelledby="door-access-reset-title"
        aria-describedby="door-access-reset-description"
        class="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-gray-950/60"
        @cancel.prevent="closeResetEntryDialog"
      >
        <form class="p-5 sm:p-6" @submit.prevent="selectedVenue && selectedRow && resetEntry(selectedVenue, selectedRow)">
          <h2 id="door-access-reset-title" class="text-lg font-bold text-gray-900">重置紀錄確認</h2>
          <p v-if="selectedVenue && selectedRow" class="mt-1 text-sm text-gray-600">{{ selectedVenue.venueName }}｜{{ formatDate(selectedRow.date) }}</p>
          <p id="door-access-reset-description" class="mt-3 text-sm leading-6 text-gray-700">重置後會清除這一天的實際進退場日期與時間、未進場狀態及原因，以及所有簽名。請確認後再重新登錄。</p>
          <p v-if="resetEntryError" role="alert" class="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ resetEntryError }}</p>
          <div class="mt-4 flex justify-end gap-3">
            <button type="button" autofocus :disabled="resettingEntry" class="rounded-lg px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100 disabled:opacity-50" @click="closeResetEntryDialog">取消</button>
            <button type="submit" :disabled="resettingEntry" class="inline-flex items-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">
              <LucideLoader2 v-if="resettingEntry" class="h-4 w-4 animate-spin" />
              確認重置
            </button>
          </div>
        </form>
      </dialog>

      <dialog
        ref="notEnteredDialog"
        aria-labelledby="door-access-not-entered-title"
        class="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-gray-950/60"
        @cancel.prevent="closeNotEnteredDialog"
      >
        <form class="p-5 sm:p-6" @submit.prevent="selectedVenue && selectedRow && saveRow(selectedVenue, selectedRow, true)">
          <h2 id="door-access-not-entered-title" class="text-lg font-bold text-gray-900">確認未進場</h2>
          <p v-if="selectedVenue && selectedRow" class="mt-1 text-sm text-gray-600">{{ selectedVenue.venueName }}｜{{ formatDate(selectedRow.date) }}</p>
          <label for="door-access-not-entered-reason" class="mt-4 block text-sm font-semibold text-gray-700">原因（選填）</label>
          <textarea
            id="door-access-not-entered-reason"
            v-model="notEnteredReason"
            rows="3"
            maxlength="16000"
            autofocus
            :disabled="!!savingRowKey"
            class="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
          <p v-if="notEnteredError" role="alert" class="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ notEnteredError }}</p>
          <div class="mt-4 flex justify-end gap-3">
            <button type="button" :disabled="!!savingRowKey" class="rounded-lg px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100 disabled:opacity-50" @click="closeNotEnteredDialog">取消</button>
            <button type="submit" :disabled="!!savingRowKey" class="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50">
              <LucideLoader2 v-if="savingRowKey" class="h-4 w-4 animate-spin" />
              確認未進場
            </button>
          </div>
        </form>
      </dialog>

      <Transition name="door-access-modal">
        <div v-if="extraVenue" class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="extra-door-access-title">
          <form class="w-full max-w-md rounded-2xl bg-white shadow-2xl" @submit.prevent="createExtraEntry">
            <div class="flex items-start justify-between border-b border-gray-100 p-5">
              <div>
                <h2 id="extra-door-access-title" class="text-lg font-bold text-gray-900">新增{{ extraDoorAccessStageLabel }}日期</h2>
                <p class="mt-1 text-sm text-gray-500">{{ extraVenue.venueName }}｜新增後再登錄實際進離場時間</p>
              </div>
              <button type="button" :disabled="extraSubmitting" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100" @click="closeExtraModal"><LucideX class="h-5 w-5" /></button>
            </div>
            <div class="space-y-4 p-5">
              <div>
                <label for="extra-door-access-date" class="mb-1.5 block text-sm font-semibold text-gray-700">日期</label>
                <FormDateInput
                  id="extra-door-access-date"
                  v-model="extraForm.date"
                  :allowed-dates="extraAllowedDates(extraVenue)"
                  required
                  class="w-full"
                />
                <p class="mt-2 text-xs leading-5 text-gray-500">
                  目前僅可新增 {{ extraAllowedDates(extraVenue).map(formatDate).join(' 或 ') }}，其他日期均不可選擇。
                </p>
              </div>
              <p v-if="extraError" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ extraError }}</p>
            </div>
            <div class="flex justify-end gap-3 border-t border-gray-100 p-5">
              <button type="button" :disabled="extraSubmitting" class="rounded-lg px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100" @click="closeExtraModal">取消</button>
              <button type="submit" :disabled="extraSubmitting || !extraForm.date" class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">
                <LucideLoader2 v-if="extraSubmitting" class="h-4 w-4 animate-spin" />
                新增日期
              </button>
            </div>
          </form>
        </div>
      </Transition>

      <Transition name="door-access-modal">
        <div v-if="pendingDelete" class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-door-access-title">
          <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div class="flex gap-3">
              <div class="flex h-10 w-10 shrink-0 self-start items-center justify-center rounded-full bg-red-100 text-red-700"><LucideTrash2 class="h-5 w-5" /></div>
              <div>
                <h2 id="delete-door-access-title" class="text-lg font-bold text-gray-900">刪除額外日期</h2>
                <p class="mt-2 text-sm leading-6 text-gray-600">確定刪除 {{ formatDate(pendingDelete.row.date) }} 的{{ extraDoorAccessStageLabel }}紀錄？已儲存的時間與簽名將一併刪除。</p>
              </div>
            </div>
            <p v-if="deleteError" class="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ deleteError }}</p>
            <div class="mt-6 flex justify-end gap-3">
              <button type="button" :disabled="!!deletingEntryId" class="rounded-lg px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100" @click="closeDeleteModal">取消</button>
              <button type="button" :disabled="!!deletingEntryId" class="inline-flex items-center gap-2 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50" @click="confirmDelete">
                <LucideLoader2 v-if="deletingEntryId" class="h-4 w-4 animate-spin" />
                確認刪除
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <Transition name="door-access-modal">
        <div
          v-if="signatureRecord"
          class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signature-record-title"
          @click.self="closeSignatureRecord"
          @keydown.esc="closeSignatureRecord"
        >
          <div class="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div class="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4">
              <div>
                <h2 id="signature-record-title" class="text-lg font-bold text-gray-900">簽名紀錄</h2>
                <p class="mt-0.5 text-sm text-gray-500">{{ signatureRecord.label }}</p>
              </div>
              <button type="button" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="關閉簽名紀錄" @click="closeSignatureRecord">
                <LucideX class="h-5 w-5" />
              </button>
            </div>

            <div class="space-y-4 p-5">
              <dl class="grid gap-3 rounded-xl bg-gray-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt class="text-xs font-medium text-gray-400">場地</dt>
                  <dd class="mt-1 font-semibold text-gray-700">{{ signatureRecord.venueName }}</dd>
                </div>
                <div>
                  <dt class="text-xs font-medium text-gray-400">使用日期</dt>
                  <dd class="mt-1 font-semibold text-gray-700">{{ formatDate(signatureRecord.date) }}</dd>
                </div>
                <div class="sm:col-span-2">
                  <dt class="text-xs font-medium text-gray-400">簽署時間</dt>
                  <dd class="mt-1 inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                    <LucideBadgeCheck class="h-4 w-4" />
                    {{ formatDateTime(signatureRecord.savedAt) }}
                  </dd>
                </div>
              </dl>

              <div class="rounded-xl border border-gray-200 bg-white p-4">
                <p class="mb-3 text-xs font-semibold text-gray-500">簽名圖檔</p>
                <div class="flex min-h-36 items-center justify-center rounded-lg bg-slate-50 p-4">
                  <img :src="signatureRecord.signature" :alt="`${signatureRecord.label}簽名紀錄`" class="max-h-48 max-w-full object-contain" />
                </div>
              </div>
            </div>

            <div class="flex justify-end border-t border-gray-100 bg-gray-50 px-5 py-4">
              <button type="button" class="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900" @click="closeSignatureRecord">關閉</button>
            </div>
          </div>
        </div>
      </Transition>

      <div v-if="activity && venues.length" id="door-access-print-area" aria-hidden="true">
        <section v-for="venue in venues" :key="`print-${venue.venueId}`" class="door-access-sheet">
          <header class="door-access-print-header">
            <img src="/images/songshan-cultural-park-logo.jpg" alt="松山文創園區" />
            <h1>松山文創園區 場地使用時段表</h1>
          </header>
          <div class="door-access-print-meta">
            <p>◎活動／展覽／演出名稱：{{ activity.activityName || '' }}</p>
            <p>◎申請單位：{{ activity.organizationName || '' }}</p>
            <div><p>◎申請場地：{{ venue.venueName }}</p><p>技術會議：{{ formatDateTime(activity.coordinationMeetingAt) }}</p></div>
            <template v-for="period in venuePeriods.get(venue.venueId)" :key="period.number">
              <p v-if="(venuePeriods.get(venue.venueId)?.length ?? 0) > 1"><strong>時段 {{ period.number }}</strong></p>
              <div class="door-access-print-dates">
                <p v-for="stage in period.stages" :key="stage.key">{{ stage.label }} {{ stage.ranges.map(range => formatActivityDateRange(range.start, range.end)).join('、') || '—' }}</p>
              </div>
            </template>
          </div>

          <table class="door-access-print-table">
            <colgroup>
              <col class="door-access-print-usage-date" />
              <col class="door-access-print-weekday" />
              <col span="2" class="door-access-print-scheduled-time" />
              <col span="2" class="door-access-print-actual-time" />
              <col span="2" class="door-access-print-signature" />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th rowspan="3">使用日期</th>
                <th rowspan="3">星期</th>
                <th colspan="2">申請時段</th>
                <th colspan="2">實際使用時間</th>
                <th rowspan="3">申請單位<br />簽章</th>
                <th rowspan="3">場地驗收<br />簽章</th>
                <th rowspan="3">備　　註</th>
              </tr>
              <tr><th>進場</th><th>離場</th><th>進場</th><th>離場</th></tr>
              <tr><th>時間</th><th>時間</th><th>日期／時間</th><th>日期／時間</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in venue.rows" :key="`print-row-${row.date}`" class="door-access-print-row">
                <td>{{ formatShortDate(row.date) }}</td>
                <td>{{ row.weekday }}</td>
                <td>{{ row.scheduledEntryTime }}</td>
                <td>{{ row.scheduledExitTime }}</td>
                <td v-if="row.notEntered" colspan="2">未進場</td>
                <template v-else>
                  <td>
                    <span v-if="row.actualEntryTime" class="door-access-print-actual-date">{{ formatDate(row.actualEntryDate ?? row.date) }}</span>
                    {{ row.actualEntryTime || '' }}
                  </td>
                  <td>
                    <span v-if="row.actualExitTime" class="door-access-print-actual-date">{{ formatDate(row.actualExitDate ?? row.date) }}</span>
                    {{ row.actualExitTime || '' }}
                  </td>
                </template>
                <td class="door-access-signature-cell"><img v-if="row.signatures.applicant" :src="row.signatures.applicant" data-print-signature alt="申請單位簽章" /></td>
                <td class="door-access-signature-cell"><img v-if="row.signatures.venueAcceptance" :src="row.signatures.venueAcceptance" data-print-signature alt="場地驗收簽章" /></td>
                <td class="door-access-print-notes">
                  <span v-if="!row.notEntered">□進場／撤場　□展演</span>
                  <span>類型：{{ rowStageLabels(venue.venueId, row).join('；') }}</span>
                  <template v-if="row.notEntered">
                    <span v-if="row.notEnteredReason" class="door-access-print-reason">未進場原因：{{ row.notEnteredReason }}</span>
                  </template>
                  <strong v-else-if="row.timeMismatch">☑實際時段與原申請不符</strong>
                  <span v-else>□實際時段與原申請不符</span>
                </td>
              </tr>
              <tr class="door-access-confirm-row">
                <th>確認<br />簽章</th>
                <td colspan="3" class="door-access-hand-signature"><strong>業務承辦單位</strong></td>
                <td colspan="5" class="door-access-fixed-notes">
                  <strong>注意事項：</strong><br />
                  1、若實際使用時段與申請時段不符，需重新計算場租費用。<br />
                  2、離場時間除最後一天為人員、設備、陳設全數離開場館計算外，其餘天數以申請單位提出閉館申請後人員全數離開計算。
                </td>
              </tr>
              <tr class="door-access-contact-row">
                <th colspan="2">申請單位<br />聯絡方式</th>
                <td colspan="7">聯絡人：{{ contactNames() }}<br />聯絡電話：{{ contactPhones() }}</td>
              </tr>
            </tbody>
          </table>

          <table class="door-access-paper-signatures">
            <thead><tr><th>場地驗收單位</th><th>維運管理單位</th><th>業務承辦單位</th></tr></thead>
            <tbody><tr><td /><td /><td /></tr></tbody>
          </table>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<style>
#door-access-print-area {
  display: none;
}

.door-access-modal-enter-active,
.door-access-modal-leave-active {
  transition: opacity 0.16s ease;
}

.door-access-modal-enter-from,
.door-access-modal-leave-to {
  opacity: 0;
}

@media print {
  @page {
    size: A4 portrait;
    margin: 8mm 10mm;
  }

  body > * {
    display: none !important;
  }

  body > #door-access-print-area {
    display: block !important;
    color: #111;
    font-family: DFKai-SB, BiauKai, "標楷體", serif;
    print-color-adjust: exact;
  }

  .door-access-sheet {
    break-after: page;
  }

  .door-access-sheet:last-child {
    break-after: auto;
  }

  .door-access-print-header {
    position: relative;
    min-height: 14mm;
    margin-bottom: 2mm;
  }

  .door-access-print-header img {
    position: absolute;
    top: 0;
    left: 0;
    width: 27mm;
    height: 12mm;
    object-fit: contain;
  }

  .door-access-print-header h1 {
    margin: 0;
    text-align: center;
    font-size: 17pt;
    line-height: 14mm;
    letter-spacing: 0.08em;
  }

  .door-access-print-meta {
    margin-bottom: 1mm;
    font-size: 10pt;
    line-height: 1.6;
  }

  .door-access-print-meta p {
    margin: 0;
  }

  .door-access-print-meta > div {
    display: flex;
    justify-content: space-between;
  }

  .door-access-print-meta > .door-access-print-dates {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 2mm;
    font-size: 9pt;
  }

  .door-access-print-table,
  .door-access-paper-signatures {
    width: 100%;
    border: 0.6mm double #111;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 8.5pt;
  }

  .door-access-print-table th,
  .door-access-print-table td,
  .door-access-paper-signatures th,
  .door-access-paper-signatures td {
    border: 0.25mm solid #111;
    padding: 1mm;
    text-align: center;
    vertical-align: middle;
  }

  .door-access-print-usage-date { width: 9%; }
  .door-access-print-weekday { width: 6%; }
  .door-access-print-scheduled-time { width: 8%; }
  .door-access-print-actual-time { width: 10%; }
  .door-access-print-signature { width: 12%; }

  .door-access-print-row {
    height: 14mm;
    break-inside: avoid;
  }

  .door-access-print-actual-date {
    display: block;
    font-size: 7.5pt;
    white-space: nowrap;
  }

  .door-access-signature-cell {
    padding: 4px !important;
  }

  .door-access-signature-cell img {
    display: block;
    width: 100%;
    height: calc(14mm - 8px - 0.25mm);
    object-fit: contain;
    object-position: center;
  }

  .door-access-print-notes {
    text-align: left !important;
    line-height: 1.45;
  }

  .door-access-print-notes span,
  .door-access-print-notes strong {
    display: block;
  }

  .door-access-print-notes strong {
    color: #b91c1c;
  }

  .door-access-print-reason {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .door-access-confirm-row,
  .door-access-contact-row,
  .door-access-paper-signatures {
    break-inside: avoid;
  }

  .door-access-confirm-row {
    height: 21mm;
  }

  .door-access-confirm-row .door-access-hand-signature {
    padding: 0;
    vertical-align: top;
  }

  .door-access-hand-signature strong {
    box-sizing: border-box;
    display: block;
    height: 7mm;
    border-bottom: 0.25mm solid #111;
    padding: 1.5mm 1mm 1mm;
    font-size: 9pt;
  }

  .door-access-fixed-notes {
    text-align: left !important;
    line-height: 1.45;
  }

  .door-access-contact-row td {
    text-align: left !important;
    white-space: pre-wrap;
  }

  .door-access-contact-row {
    height: 16mm;
  }

  .door-access-paper-signatures {
    margin-top: 1mm;
  }

  .door-access-paper-signatures th {
    height: 7mm;
    font-size: 9pt;
  }

  .door-access-paper-signatures td {
    height: 29mm;
  }
}
</style>
