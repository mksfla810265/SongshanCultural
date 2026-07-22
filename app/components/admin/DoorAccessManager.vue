<script setup lang="ts">
type SignatureKey = 'applicant' | 'venueAcceptance'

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
  actualEntryTime: string | null
  actualExitTime: string | null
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
  periodStart: string | null
  periodEnd: string | null
  cleanupRequirements: string | null
  advertisingPanels: string | null
  rows: DoorAccessRow[]
}

interface DoorAccessPayload {
  activity: DoorAccessActivity
  venues: DoorAccessVenue[]
}

interface TimeDraft {
  actualEntryTime: string
  actualExitTime: string
}

const props = withDefaults(defineProps<{
  activityId: string
  date?: string
}>(), {
  date: '',
})

const endpoint = computed(() => `/api/admin/venue-ops/activities/${props.activityId}/door-access`)
const { data, status, error: loadError, refresh } = useFetch<DoorAccessPayload>(endpoint)
const expandedVenueIds = ref<string[]>([])
const timeDrafts = reactive<Record<string, TimeDraft>>({})
const savingRowKey = ref<string | null>(null)
const signingKey = ref<string | null>(null)
const rowErrors = reactive<Record<string, string>>({})
const savingVenueId = ref<string | null>(null)
const venueErrors = reactive<Record<string, string>>({})
const extraVenueId = ref<string | null>(null)
const extraSubmitting = ref(false)
const extraError = ref('')
const extraForm = reactive({
  date: '',
  actualEntryTime: '08:00',
  actualExitTime: '22:00',
})
const pendingDelete = ref<{ venueId: string, row: DoorAccessRow } | null>(null)
const deletingEntryId = ref<string | null>(null)
const deleteError = ref('')

const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'))
const minutes = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, '0'))
const signatureUnits: Array<{ key: SignatureKey, label: string }> = [
  { key: 'applicant', label: '申請單位' },
  { key: 'venueAcceptance', label: '場地驗收' },
]

const backRoute = computed(() => ({
  path: `/admin/venue-ops/${props.activityId}`,
  query: props.date ? { date: props.date } : undefined,
}))
const activity = computed(() => data.value?.activity ?? null)
const venues = computed(() => data.value?.venues ?? [])
const extraVenue = computed(() => venues.value.find(venue => venue.venueId === extraVenueId.value) ?? null)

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

function syncTimeDraft(venueId: string, row: DoorAccessRow) {
  const key = rowKey(venueId, row)
  if (timeDrafts[key]) return
  timeDrafts[key] = {
    actualEntryTime: row.actualEntryTime || '',
    actualExitTime: row.actualExitTime || '',
  }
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
  field: keyof TimeDraft,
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

function setExtraTimePart(field: 'actualEntryTime' | 'actualExitTime', part: 'hour' | 'minute', value: string) {
  const currentHour = timePart(extraForm[field], 'hour') || '00'
  const currentMinute = timePart(extraForm[field], 'minute') || '00'
  extraForm[field] = part === 'hour'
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

function isRowDirty(venueId: string, row: DoorAccessRow) {
  const draft = draftFor(venueId, row)
  return draft.actualEntryTime !== (row.actualEntryTime || '')
    || draft.actualExitTime !== (row.actualExitTime || '')
}

function canSign(venueId: string, row: DoorAccessRow) {
  return Boolean(
    row.id
    && row.actualEntryTime
    && row.actualExitTime
    && !isRowDirty(venueId, row),
  )
}

function responseMessage(cause: unknown, fallback: string) {
  const failure = cause as any
  const validationErrors = failure?.data?.errors
  const firstValidationError = validationErrors && Object.values(validationErrors).flat()[0]
  return String(firstValidationError || failure?.data?.message || failure?.message || fallback)
}

function replaceRow(venueId: string, saved: DoorAccessRow) {
  const venue = venues.value.find(item => item.venueId === venueId)
  if (!venue) return

  const index = venue.rows.findIndex(row => row.date === saved.date)
  if (index >= 0) venue.rows[index] = saved
  else venue.rows.push(saved)
  venue.rows.sort((left, right) => left.date.localeCompare(right.date))
  timeDrafts[rowKey(venueId, saved)] = {
    actualEntryTime: saved.actualEntryTime || '',
    actualExitTime: saved.actualExitTime || '',
  }
}

async function saveRow(venue: DoorAccessVenue, row: DoorAccessRow) {
  const key = rowKey(venue.venueId, row)
  const draft = draftFor(venue.venueId, row)
  savingRowKey.value = key
  rowErrors[key] = ''

  try {
    const saved = await $fetch<DoorAccessRow>(
      `${endpoint.value}/venues/${encodeURIComponent(venue.venueId)}/entries/${row.date}`,
      {
        method: 'PUT',
        body: {
          actualEntryTime: draft.actualEntryTime || null,
          actualExitTime: draft.actualExitTime || null,
        },
      },
    )
    replaceRow(venue.venueId, saved)
  }
  catch (cause) {
    rowErrors[key] = responseMessage(cause, '實際使用時間儲存失敗')
  }
  finally {
    savingRowKey.value = null
  }
}

async function saveVenueSettings(venue: DoorAccessVenue) {
  savingVenueId.value = venue.venueId
  venueErrors[venue.venueId] = ''

  try {
    const saved = await $fetch<Pick<DoorAccessVenue, 'cleanupRequirements' | 'advertisingPanels'>>(
      `${endpoint.value}/venues/${encodeURIComponent(venue.venueId)}`,
      {
        method: 'PUT',
        body: {
          cleanupRequirements: venue.cleanupRequirements,
          advertisingPanels: venue.advertisingPanels,
        },
      },
    )
    venue.cleanupRequirements = saved.cleanupRequirements
    venue.advertisingPanels = saved.advertisingPanels
  }
  catch (cause) {
    venueErrors[venue.venueId] = responseMessage(cause, '場地需求儲存失敗')
  }
  finally {
    savingVenueId.value = null
  }
}

async function saveSignature(venue: DoorAccessVenue, row: DoorAccessRow, key: SignatureKey, signature: string) {
  if (!row.id || row.signatureSaved[key]) return
  const stateKey = `${row.id}:${key}`
  signingKey.value = stateKey
  rowErrors[rowKey(venue.venueId, row)] = ''

  try {
    const saved = await $fetch<DoorAccessRow>(`${endpoint.value}/entries/${row.id}/signature`, {
      method: 'POST',
      body: { key, signature },
    })
    replaceRow(venue.venueId, saved)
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

function openExtraModal(venue: DoorAccessVenue) {
  extraVenueId.value = venue.venueId
  extraForm.date = ''
  extraForm.actualEntryTime = '08:00'
  extraForm.actualExitTime = '22:00'
  extraError.value = ''
}

function closeExtraModal() {
  if (extraSubmitting.value) return
  extraVenueId.value = null
  extraError.value = ''
}

async function createExtraEntry() {
  const venue = extraVenue.value
  if (!venue || !extraForm.date) {
    extraError.value = '請選擇日期並填寫實際進場、離場時間'
    return
  }

  extraSubmitting.value = true
  extraError.value = ''
  try {
    const saved = await $fetch<DoorAccessRow>(
      `${endpoint.value}/venues/${encodeURIComponent(venue.venueId)}/extra-entries`,
      {
        method: 'POST',
        body: { ...extraForm },
      },
    )
    replaceRow(venue.venueId, saved)
    extraVenueId.value = null
  }
  catch (cause) {
    extraError.value = responseMessage(cause, '新增額外日期失敗')
  }
  finally {
    extraSubmitting.value = false
  }
}

function requestDelete(venue: DoorAccessVenue, row: DoorAccessRow) {
  if (!row.isExtra || !row.id) return
  pendingDelete.value = { venueId: venue.venueId, row }
  deleteError.value = ''
}

function closeDeleteModal() {
  if (deletingEntryId.value) return
  pendingDelete.value = null
  deleteError.value = ''
}

async function confirmDelete() {
  const pending = pendingDelete.value
  if (!pending?.row.id) return
  deletingEntryId.value = pending.row.id
  deleteError.value = ''

  try {
    await $fetch(`${endpoint.value}/entries/${pending.row.id}`, { method: 'DELETE' })
    const venue = venues.value.find(item => item.venueId === pending.venueId)
    if (venue) venue.rows = venue.rows.filter(row => row.id !== pending.row.id)
    delete timeDrafts[rowKey(pending.venueId, pending.row)]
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

function venuePeriod(venue: DoorAccessVenue) {
  if (!venue.periodStart && !venue.periodEnd) return '—'
  if (venue.periodStart === venue.periodEnd) return formatDate(venue.periodStart)
  return `${formatDate(venue.periodStart)}～${formatDate(venue.periodEnd)}`
}

function contactNames() {
  const names = activity.value?.contacts.map(contact => contact.name).filter(Boolean) ?? []
  return names.join('、') || '—'
}

function contactPhones() {
  const phones = activity.value?.contacts.map(contact => contact.phone).filter(Boolean) ?? []
  return phones.join('、') || '—'
}

function printSheets() {
  if (import.meta.server) return
  window.print()
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <NuxtLink :to="backRoute" class="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
          <LucideArrowLeft class="h-4 w-4" />
          返回場務詳情
        </NuxtLink>
        <h1 class="mt-3 text-2xl font-bold text-gray-900">開關門登錄</h1>
        <p class="mt-1 text-sm text-gray-500">依場地與申請日期登錄實際進離場時間，完成申請單位及場地驗收簽章。</p>
      </div>
      <button
        v-if="venues.length"
        type="button"
        class="inline-flex items-center justify-center gap-2 rounded-lg border border-teal-700 bg-white px-4 py-2.5 text-sm font-semibold text-teal-700 hover:bg-teal-50"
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
      <p>開關門資料載入失敗。</p>
      <button type="button" class="mt-3 rounded-lg bg-red-700 px-4 py-2 font-medium text-white" @click="refresh()">重新載入</button>
    </div>

    <template v-else-if="activity">
      <section class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
      </section>

      <section v-if="venues.length" class="space-y-4">
        <article v-for="venue in venues" :key="venue.venueId" class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <button
            type="button"
            class="flex w-full items-center justify-between gap-4 p-5 text-left hover:bg-gray-50"
            :aria-expanded="isVenueExpanded(venue.venueId)"
            @click="toggleVenue(venue.venueId)"
          >
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-lg font-bold text-gray-900">{{ venue.venueName }}</h2>
                <span class="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700">{{ venue.rows.length }} 天</span>
              </div>
              <p class="mt-1 text-sm text-gray-500">申請期間：{{ venuePeriod(venue) }}</p>
            </div>
            <LucideChevronDown class="h-5 w-5 shrink-0 text-gray-400 transition-transform" :class="isVenueExpanded(venue.venueId) ? 'rotate-180' : ''" />
          </button>

          <div v-show="isVenueExpanded(venue.venueId)" class="border-t border-gray-100 p-5">
            <div class="mb-5 grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:grid-cols-2">
              <div>
                <label :for="`cleanup-${venue.venueId}`" class="mb-1.5 block text-sm font-semibold text-gray-700">清運需求</label>
                <textarea
                  :id="`cleanup-${venue.venueId}`"
                  v-model="venue.cleanupRequirements"
                  rows="3"
                  maxlength="5000"
                  placeholder="請填寫此場地的清運需求"
                  class="w-full resize-y rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>
              <div>
                <label :for="`advertising-${venue.venueId}`" class="mb-1.5 block text-sm font-semibold text-gray-700">廣告版面</label>
                <textarea
                  :id="`advertising-${venue.venueId}`"
                  v-model="venue.advertisingPanels"
                  rows="3"
                  maxlength="5000"
                  placeholder="請填寫此場地的廣告版面需求"
                  class="w-full resize-y rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>
              <div class="lg:col-span-2 flex flex-wrap items-center justify-end gap-3">
                <p v-if="venueErrors[venue.venueId]" class="mr-auto text-sm text-red-700">{{ venueErrors[venue.venueId] }}</p>
                <button
                  type="button"
                  :disabled="savingVenueId === venue.venueId"
                  class="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
                  @click="saveVenueSettings(venue)"
                >
                  <LucideLoader2 v-if="savingVenueId === venue.venueId" class="h-4 w-4 animate-spin" />
                  儲存場地需求
                </button>
                <button type="button" class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800" @click="openExtraModal(venue)">
                  <LucideCalendarPlus class="h-4 w-4" />
                  新增額外日期
                </button>
              </div>
            </div>

            <div class="space-y-4">
              <article v-for="row in venue.rows" :key="row.date" class="rounded-xl border p-4" :class="row.isExtra ? 'border-amber-200 bg-amber-50/40' : 'border-gray-200'">
                <div class="grid gap-4 xl:grid-cols-[1.05fr_0.9fr_1.8fr_auto] xl:items-start">
                  <div>
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="text-base font-bold text-gray-900">{{ formatDate(row.date) }}</span>
                      <span class="rounded-md bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-600">星期{{ row.weekday }}</span>
                      <span class="rounded-md px-2 py-1 text-xs font-semibold" :class="row.isExtra ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'">{{ row.stageLabel }}</span>
                    </div>
                    <p v-if="row.timeMismatch" class="mt-2 inline-flex items-center gap-1.5 rounded-md bg-red-100 px-2.5 py-1.5 text-xs font-bold text-red-700">
                      <LucideTriangleAlert class="h-4 w-4" />
                      實際時段與原申請不符
                    </p>
                  </div>

                  <div class="rounded-lg bg-gray-50 px-3 py-2 text-sm">
                    <p class="text-xs font-semibold text-gray-500">申請時段</p>
                    <p class="mt-1 font-bold text-gray-800">{{ row.scheduledEntryTime }}－{{ row.scheduledExitTime }}</p>
                  </div>

                  <div class="grid gap-3 sm:grid-cols-2">
                    <div v-for="field in (['actualEntryTime', 'actualExitTime'] as const)" :key="field">
                      <p class="mb-1.5 text-xs font-semibold text-gray-500">實際{{ field === 'actualEntryTime' ? '進場' : '離場' }}</p>
                      <div class="flex items-center gap-1.5">
                        <select
                          :value="timePart(draftFor(venue.venueId, row)[field], 'hour')"
                          class="rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm focus:border-teal-500 focus:outline-none"
                          @change="setDraftTimePart(venue.venueId, row, field, 'hour', ($event.target as HTMLSelectElement).value)"
                        >
                          <option value="" disabled>時</option>
                          <option v-for="hour in hours" :key="hour" :value="hour">{{ hour }}</option>
                        </select>
                        <span class="font-bold text-gray-400">:</span>
                        <select
                          :value="timePart(draftFor(venue.venueId, row)[field], 'minute')"
                          class="rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm focus:border-teal-500 focus:outline-none"
                          @change="setDraftTimePart(venue.venueId, row, field, 'minute', ($event.target as HTMLSelectElement).value)"
                        >
                          <option value="" disabled>分</option>
                          <option v-for="minute in minutes" :key="minute" :value="minute">{{ minute }}</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div class="flex gap-2 xl:justify-end">
                    <button
                      type="button"
                      :disabled="savingRowKey === rowKey(venue.venueId, row) || !isRowDirty(venue.venueId, row)"
                      class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
                      @click="saveRow(venue, row)"
                    >
                      <LucideLoader2 v-if="savingRowKey === rowKey(venue.venueId, row)" class="h-4 w-4 animate-spin" />
                      儲存時間
                    </button>
                    <button v-if="row.isExtra" type="button" class="rounded-lg border border-red-200 p-2 text-red-700 hover:bg-red-50" title="刪除額外日期" @click="requestDelete(venue, row)">
                      <LucideTrash2 class="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <p v-if="rowErrors[rowKey(venue.venueId, row)]" class="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ rowErrors[rowKey(venue.venueId, row)] }}</p>
                <p v-else-if="!canSign(venue.venueId, row)" class="mt-3 text-xs text-gray-500">請先填寫並儲存實際進場與離場時間，再完成雙方簽章。</p>

                <div class="mt-4 grid gap-3 border-t border-gray-100 pt-4 sm:grid-cols-2">
                  <div v-for="unit in signatureUnits" :key="unit.key" class="rounded-xl bg-white p-3 ring-1 ring-gray-200">
                    <SignaturePad
                      :model-value="row.signatures[unit.key]"
                      :label="`${unit.label}簽名`"
                      :width="360"
                      :height="140"
                      fluid
                      require-confirmation
                      :confirmed="row.signatureSaved[unit.key]"
                      :disabled="!canSign(venue.venueId, row) || row.signatureSaved[unit.key]"
                      :saving="signatureSaving(row, unit.key)"
                      @save="saveSignature(venue, row, unit.key, $event)"
                    />
                    <p v-if="row.signatureSavedAt[unit.key]" class="mt-2 text-xs font-medium text-emerald-700">已於 {{ formatDateTime(row.signatureSavedAt[unit.key]) }} 儲存</p>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </article>
      </section>

      <p v-else class="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">此活動尚未設定申請場地。</p>
    </template>

    <Teleport to="body">
      <Transition name="door-access-modal">
        <div v-if="extraVenue" class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="extra-door-access-title">
          <form class="w-full max-w-lg rounded-2xl bg-white shadow-2xl" @submit.prevent="createExtraEntry">
            <div class="flex items-start justify-between border-b border-gray-100 p-5">
              <div>
                <h2 id="extra-door-access-title" class="text-lg font-bold text-gray-900">新增額外進退場日期</h2>
                <p class="mt-1 text-sm text-gray-500">{{ extraVenue.venueName }}｜僅能新增於原申請期間之前或之後</p>
              </div>
              <button type="button" :disabled="extraSubmitting" class="rounded-lg p-2 text-gray-400 hover:bg-gray-100" @click="closeExtraModal"><LucideX class="h-5 w-5" /></button>
            </div>
            <div class="space-y-5 p-5">
              <div>
                <label for="extra-door-access-date" class="mb-1.5 block text-sm font-semibold text-gray-700">日期</label>
                <FormDateInput id="extra-door-access-date" v-model="extraForm.date" required class="w-full" />
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <div v-for="field in (['actualEntryTime', 'actualExitTime'] as const)" :key="field">
                  <p class="mb-1.5 text-sm font-semibold text-gray-700">實際{{ field === 'actualEntryTime' ? '進場' : '離場' }}時間</p>
                  <div class="flex items-center gap-2">
                    <select :value="timePart(extraForm[field], 'hour')" class="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm" @change="setExtraTimePart(field, 'hour', ($event.target as HTMLSelectElement).value)">
                      <option v-for="hour in hours" :key="hour" :value="hour">{{ hour }}</option>
                    </select>
                    <span>:</span>
                    <select :value="timePart(extraForm[field], 'minute')" class="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm" @change="setExtraTimePart(field, 'minute', ($event.target as HTMLSelectElement).value)">
                      <option v-for="minute in minutes" :key="minute" :value="minute">{{ minute }}</option>
                    </select>
                  </div>
                </div>
              </div>
              <p v-if="extraError" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ extraError }}</p>
            </div>
            <div class="flex justify-end gap-3 border-t border-gray-100 p-5">
              <button type="button" :disabled="extraSubmitting" class="rounded-lg px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100" @click="closeExtraModal">取消</button>
              <button type="submit" :disabled="extraSubmitting" class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">
                <LucideLoader2 v-if="extraSubmitting" class="h-4 w-4 animate-spin" />
                儲存並新增
              </button>
            </div>
          </form>
        </div>
      </Transition>

      <Transition name="door-access-modal">
        <div v-if="pendingDelete" class="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-door-access-title">
          <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div class="flex gap-3">
              <div class="rounded-full bg-red-100 p-2 text-red-700"><LucideTrash2 class="h-5 w-5" /></div>
              <div>
                <h2 id="delete-door-access-title" class="text-lg font-bold text-gray-900">刪除額外日期</h2>
                <p class="mt-2 text-sm leading-6 text-gray-600">確定刪除 {{ formatDate(pendingDelete.row.date) }} 的額外進退場紀錄？已儲存的時間與簽名將一併刪除。</p>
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

      <div v-if="activity && venues.length" id="door-access-print-area" aria-hidden="true">
        <section v-for="venue in venues" :key="`print-${venue.venueId}`" class="door-access-sheet">
          <header class="door-access-print-header">
            <img src="/images/songshan-cultural-park-logo.jpg" alt="松山文創園區" />
            <h1>松山文創園區 場地使用時段表</h1>
          </header>
          <div class="door-access-print-meta">
            <p>◎活動／展覽／演出名稱：{{ activity.activityName || '' }}</p>
            <p>◎申請單位：{{ activity.organizationName || '' }}</p>
            <div><p>◎申請期間：{{ venuePeriod(venue) }}</p><p>技術協調會議：{{ formatDate(activity.coordinationMeetingAt) }}</p></div>
            <p>◎申請場地：{{ venue.venueName }}</p>
          </div>

          <table class="door-access-print-table">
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
              <tr><th>時間</th><th>時間</th><th>時間</th><th>時間</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in venue.rows" :key="`print-row-${row.date}`" class="door-access-print-row">
                <td>{{ formatShortDate(row.date) }}</td>
                <td>{{ row.weekday }}</td>
                <td>{{ row.scheduledEntryTime }}</td>
                <td>{{ row.scheduledExitTime }}</td>
                <td>{{ row.actualEntryTime || '' }}</td>
                <td>{{ row.actualExitTime || '' }}</td>
                <td><img v-if="row.signatures.applicant" :src="row.signatures.applicant" alt="申請單位簽章" /></td>
                <td><img v-if="row.signatures.venueAcceptance" :src="row.signatures.venueAcceptance" alt="場地驗收簽章" /></td>
                <td class="door-access-print-notes">
                  <span>□進退場　□展演</span>
                  <span>類型：{{ row.stageLabel }}</span>
                  <strong v-if="row.timeMismatch">☑實際時段與原申請不符</strong>
                  <span v-else>□實際時段與原申請不符</span>
                </td>
              </tr>
              <tr class="door-access-confirm-row">
                <th>確認<br />簽章</th>
                <td colspan="3"><strong>業務承辦單位</strong></td>
                <td colspan="5" class="door-access-fixed-notes">
                  <strong>注意事項：</strong><br />
                  1、若實際使用時段與申請時段不符，需重新計算場租費用。<br />
                  2、離場時間除最後一天為人員、設備、陳設全數離開場館計算外，其餘天數以申請單位提出閉館申請後人員全數離開計算。
                </td>
              </tr>
              <tr class="door-access-needs-row">
                <th>需求<br />說明</th>
                <td colspan="8">
                  <p>1、使用新版合約。</p>
                  <p>2、清運需求：{{ venue.cleanupRequirements || '' }}</p>
                  <p>3、廣告版面：{{ venue.advertisingPanels || '' }}</p>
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

  .door-access-print-table th:nth-child(1) { width: 9%; }
  .door-access-print-table th:nth-child(2) { width: 7%; }
  .door-access-print-table th:nth-child(3),
  .door-access-print-table th:nth-child(4),
  .door-access-print-table th:nth-child(5),
  .door-access-print-table th:nth-child(6) { width: 9%; }
  .door-access-print-table th:nth-child(7),
  .door-access-print-table th:nth-child(8) { width: 12%; }
  .door-access-print-table th:nth-child(9) { width: 25%; }

  .door-access-print-row {
    height: 14mm;
    break-inside: avoid;
  }

  .door-access-print-row img {
    display: block;
    width: 100%;
    max-height: 11mm;
    object-fit: contain;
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

  .door-access-confirm-row,
  .door-access-needs-row,
  .door-access-contact-row,
  .door-access-paper-signatures {
    break-inside: avoid;
  }

  .door-access-confirm-row {
    height: 21mm;
  }

  .door-access-fixed-notes {
    text-align: left !important;
    line-height: 1.45;
  }

  .door-access-needs-row {
    height: 20mm;
  }

  .door-access-needs-row td,
  .door-access-contact-row td {
    text-align: left !important;
    white-space: pre-wrap;
  }

  .door-access-needs-row p {
    margin: 0 0 1mm;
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
