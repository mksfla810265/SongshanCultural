<script setup lang="ts">
import { toTaipeiTimestamp } from '~~/shared/utils/date'
import { inlineApiErrorMessage } from '~/utils/apiError'
import { OPERATIONS_ACTIVITY_SEARCH_API } from '~~/shared/constants/activity-search'
import { getVenueById, normalizeVenueId } from '~~/shared/constants/venues'

type SignatureKey = 'applicant' | 'venueOps'
type HandoverMode = 'handover' | 'return'

interface EquipmentItem {
  id: string
  sourceVenueName?: string
  name: string
  dimensions?: string | null
  quantity: number
  unit?: string | null
}

interface HandoverVenue {
  venueId: string
  venueName: string
  hasEquipment?: boolean
  requiresSignatures?: boolean
  equipment?: EquipmentItem[]
  handover?: {
    venueItemsConfirmed?: boolean
    cleanupConfirmed?: boolean
    otherNotes?: string | null
    timestamp?: string | null
  } | null
  return?: {
    cleanupConfirmed?: boolean
    otherNotes?: string | null
    timestamp?: string | null
    equipmentHandoverSheet?: {
      completed?: boolean
      items?: EquipmentItem[]
      signatures?: Partial<Record<SignatureKey, string>>
      signatureSaved?: Partial<Record<SignatureKey, boolean>>
      signatureSavedAt?: Partial<Record<SignatureKey, string | null>>
    } | null
    signatures?: Partial<Record<SignatureKey, string>>
  } | null
  equipmentHandoverSheet?: {
    completed?: boolean
    items?: EquipmentItem[]
    signatures?: Partial<Record<SignatureKey, string>>
    signatureSaved?: Partial<Record<SignatureKey, boolean>>
    signatureSavedAt?: Partial<Record<SignatureKey, string | null>>
  } | null
  signatures?: Partial<Record<SignatureKey, string>>
}

interface HandoverPayload {
  id?: string
  activityName?: string | null
  organizationName?: string | null
  venueId?: string
  venueIds?: string[]
  venues?: HandoverVenue[]
}

interface ActivityDetail {
  id: string
  activityName?: string | null
  organizationName?: string | null
  venueId?: string
  venueIds?: string[]
}

interface NormalizedVenue {
  venueId: string
  venueName: string
  hasEquipment: boolean
  requiresSignatures: boolean
  equipment: EquipmentItem[]
  handover?: HandoverVenue['handover']
  returnRecord?: HandoverVenue['return']
  equipmentHandoverSheet?: HandoverVenue['equipmentHandoverSheet']
  signatures?: HandoverVenue['signatures']
}

const props = defineProps<{
  activityId: string
  apiPath: string
  backTo: string | Record<string, any>
}>()

const readOnly = useActivitySearchReadOnly()
const operationsSearch = useOperationsActivitySearch()

const signatureKeys: SignatureKey[] = ['applicant', 'venueOps']
const signatureUnits = [
  { key: 'applicant', label: '活動單位' },
  { key: 'venueOps', label: '場務單位' },
]

const { data, status, error, refresh } = useFetch<HandoverPayload>(() => operationsSearch.value
  ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${props.activityId}/handover`
  : props.apiPath)
const { data: activity, status: activityStatus } = useFetch<ActivityDetail>(
  computed(() => operationsSearch.value
    ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${props.activityId}`
    : `/api/admin/venue-ops/activities/${props.activityId}`),
)

const expanded = ref<Record<string, boolean>>({})
const confirmed = ref<Record<string, boolean>>({})
const cleanupConfirmed = ref<Record<string, boolean>>({})
const notes = ref<Record<string, string>>({})
const returnNotes = ref<Record<string, string>>({})
const signatures = ref<Record<string, Record<SignatureKey, string>>>({})
const signatureSaved = ref<Record<string, Record<SignatureKey, boolean>>>({})
const signatureSavedAt = ref<Record<string, Record<SignatureKey, string | null>>>({})
const returnSignatures = ref<Record<string, Record<SignatureKey, string>>>({})
const returnSignatureSaved = ref<Record<string, Record<SignatureKey, boolean>>>({})
const returnSignatureSavedAt = ref<Record<string, Record<SignatureKey, string | null>>>({})
const submittingVenueId = ref<string | null>(null)
const submittingReturnVenueId = ref<string | null>(null)
const savingSignature = ref<string | null>(null)
const pendingSignature = ref<{ mode: HandoverMode, venueId: string, key: SignatureKey } | null>(null)
const signatureSuccess = ref<{ mode: HandoverMode, venueId: string, key: SignatureKey } | null>(null)
const saveError = ref('')
const saveSuccess = ref('')

const isLoading = computed(() => status.value === 'pending' && activityStatus.value === 'pending')
const activityName = computed(() => data.value?.activityName || activity.value?.activityName || '未命名活動')
const organizationName = computed(() => data.value?.organizationName || activity.value?.organizationName || '-')
const venues = computed<NormalizedVenue[]>(() => mergeVenues(data.value, activity.value))
const totalEquipmentCount = computed(() =>
  venues.value.reduce((total, venue) => total + venue.equipment.length, 0),
)

watch(
  venues,
  (items) => {
    for (const venue of items) {
      const venueId = venue.venueId
      const nextSignatures = normalizeSignatures({
        ...venue.equipmentHandoverSheet?.signatures,
        ...venue.signatures,
      })
      const nextSaved = normalizeSignatureSaved(
        venue.equipmentHandoverSheet?.signatureSaved,
        nextSignatures,
        !!venue.equipmentHandoverSheet?.completed,
      )
      const nextReturnSignatures = normalizeSignatures({
        ...venue.returnRecord?.equipmentHandoverSheet?.signatures,
        ...venue.returnRecord?.signatures,
      })
      const nextReturnSaved = normalizeSignatureSaved(
        venue.returnRecord?.equipmentHandoverSheet?.signatureSaved,
        nextReturnSignatures,
        !!venue.returnRecord?.cleanupConfirmed,
      )

      expanded.value[venueId] ??= venue.hasEquipment
      confirmed.value[venueId] = !!venue.handover?.venueItemsConfirmed
      cleanupConfirmed.value[venueId] = !!venue.returnRecord?.cleanupConfirmed
      notes.value[venueId] = venue.handover?.otherNotes || ''
      returnNotes.value[venueId] = venue.returnRecord?.otherNotes || ''
      signatures.value[venueId] = nextSignatures
      signatureSaved.value[venueId] = nextSaved
      signatureSavedAt.value[venueId] = normalizeSignatureSavedAt(venue.equipmentHandoverSheet?.signatureSavedAt)
      returnSignatures.value[venueId] = nextReturnSignatures
      returnSignatureSaved.value[venueId] = nextReturnSaved
      returnSignatureSavedAt.value[venueId] = normalizeSignatureSavedAt(venue.returnRecord?.equipmentHandoverSheet?.signatureSavedAt)
    }
  },
  { immediate: true },
)

const pendingSignatureLabel = computed(() =>
  pendingSignature.value ? signatureLabel(pendingSignature.value.key) : '',
)
const signatureSuccessLabel = computed(() =>
  signatureSuccess.value ? signatureLabel(signatureSuccess.value.key) : '',
)
const signatureSuccessSavedAt = computed(() => {
  if (!signatureSuccess.value) return null
  const savedAt = signatureSuccess.value.mode === 'return'
    ? returnSignatureSavedAt.value
    : signatureSavedAt.value
  return savedAt[signatureSuccess.value.venueId]?.[signatureSuccess.value.key] ?? null
})

function mergeVenues(payload?: HandoverPayload | null, activityDetail?: ActivityDetail | null) {
  const byId = new Map<string, HandoverVenue>()

  for (const venue of payload?.venues ?? []) {
    if (!venue?.venueId) continue
    byId.set(normalizeHandoverVenueId(venue.venueId), venue)
  }

  const ids = normalizeVenueIds([
    ...(payload?.venueIds ?? []),
    payload?.venueId,
    ...(activityDetail?.venueIds ?? []),
    activityDetail?.venueId,
    ...Array.from(byId.keys()),
  ])

  return ids.map((venueId) => {
    const source = byId.get(venueId)
    const equipment = resolveEquipment(source, venueId)
    const hasEquipment = source?.hasEquipment ?? equipment.length > 0
    const requiresSignatures = source?.requiresSignatures ?? hasEquipment

    return {
      venueId,
      venueName: source?.venueName || getVenueById(venueId)?.name || '未命名場地',
      hasEquipment,
      requiresSignatures,
      equipment,
      handover: source?.handover ?? null,
      returnRecord: source?.return ?? null,
      equipmentHandoverSheet: source?.equipmentHandoverSheet ?? null,
      signatures: source?.signatures,
    }
  })
}

function normalizeVenueIds(values: Array<string | null | undefined>) {
  return Array.from(new Set(values.map(value => normalizeHandoverVenueId(value)).filter((value): value is string => !!value)))
}

function normalizeHandoverVenueId(value: string | null | undefined) {
  const id = value?.trim()
  if (!id) return ''
  return normalizeVenueId(id)
}

function resolveEquipment(source: HandoverVenue | undefined, venueId: string) {
  const explicitEquipment = normalizeEquipment(source?.equipment)
  if (explicitEquipment.length) return explicitEquipment

  const savedEquipment = normalizeEquipment(source?.equipmentHandoverSheet?.items)
  if (savedEquipment.length) return savedEquipment

  return []
}

function normalizeEquipment(items: HandoverVenue['equipment']) {
  if (!Array.isArray(items)) return []

  return items
    .map((item, index) => ({
      id: item.id || `${item.name || 'equipment'}-${index}`,
      sourceVenueName: item.sourceVenueName,
      name: String(item.name || '').trim(),
      dimensions: item.dimensions ?? null,
      quantity: normalizeQuantity(item.quantity),
      unit: item.unit ?? null,
    }))
    .filter(item => item.name && item.quantity > 0)
}

function normalizeQuantity(value: unknown) {
  const quantity = Number(value)
  if (!Number.isFinite(quantity)) return 0
  return Math.max(0, Math.floor(quantity))
}

function blankSignatures(): Record<SignatureKey, string> {
  return {
    applicant: '',
    venueOps: '',
  }
}

function blankSignatureSaved(): Record<SignatureKey, boolean> {
  return {
    applicant: false,
    venueOps: false,
  }
}

function blankSignatureSavedAt(): Record<SignatureKey, string | null> {
  return {
    applicant: null,
    venueOps: null,
  }
}

function normalizeSignatures(source?: Partial<Record<SignatureKey, string>>) {
  return {
    applicant: source?.applicant || '',
    venueOps: source?.venueOps || '',
  }
}

function normalizeSignatureSaved(
  source: Partial<Record<SignatureKey, boolean>> | undefined,
  currentSignatures: Record<SignatureKey, string>,
  completed: boolean,
) {
  if (completed) {
    return {
      applicant: true,
      venueOps: true,
    }
  }

  return {
    applicant: !!source?.applicant || !!currentSignatures.applicant,
    venueOps: !!source?.venueOps || !!currentSignatures.venueOps,
  }
}

function normalizeSignatureSavedAt(
  source: Partial<Record<SignatureKey, string | null>> | undefined,
) {
  return { ...blankSignatureSavedAt(), ...source }
}

function signatureLabel(key: string) {
  const labels: Record<string, string> = {
    applicant: '活動單位',
    venueOps: '場務單位',
  }
  return labels[key] || key
}

function isHandoverCompleted(venue: NormalizedVenue) {
  const sheetCompleted = !venue.hasEquipment || !!venue.equipmentHandoverSheet?.completed
  return !!venue.handover?.venueItemsConfirmed && sheetCompleted
}

function applicantHandoverSignedAt(venue: NormalizedVenue) {
  return signatureSavedAt.value[venue.venueId]?.applicant
}

function isReturnCompleted(venue: NormalizedVenue) {
  return !!venue.returnRecord?.cleanupConfirmed
}

function applicantReturnSignedAt(venue: NormalizedVenue) {
  return returnSignatureSavedAt.value[venue.venueId]?.applicant
}

function canSave(venue: NormalizedVenue) {
  if (readOnly.value || !venue.hasEquipment || isHandoverCompleted(venue)) return false
  if (!confirmed.value[venue.venueId]) return false

  return areAllSignaturesSaved(signatureSaved.value[venue.venueId] || blankSignatureSaved())
}

function saveDisabledReason(venue: NormalizedVenue) {
  if (isHandoverCompleted(venue)) return ''
  if (canSave(venue)) return ''
  if (!confirmed.value[venue.venueId]) return '請先勾選「完成場地設備點交確認」。'
  if (venue.hasEquipment && !areAllSignaturesSaved(signatureSaved.value[venue.venueId] || blankSignatureSaved())) {
    return '請先在雙方簽名區逐一按「儲存」，完成簽名上傳。'
  }
  return ''
}

function canSaveReturn(venue: NormalizedVenue) {
  if (readOnly.value || isReturnCompleted(venue)) return false
  return canStartReturn(venue)
    && returnSignaturesSatisfied(venue)
    && !!cleanupConfirmed.value[venue.venueId]
}

function canStartReturn(venue: NormalizedVenue) {
  return venue.hasEquipment && isHandoverCompleted(venue)
}

function returnDisabledReason(venue: NormalizedVenue) {
  if (isReturnCompleted(venue) || canSaveReturn(venue)) return ''
  if (!canStartReturn(venue)) return '請先完成場地設備點交。'
  if (!returnSignaturesSatisfied(venue)) {
    return '請先在點回雙方簽名區逐一按「儲存」，完成簽名上傳。'
  }
  if (!cleanupConfirmed.value[venue.venueId]) return '請先勾選「完成場地點回確認」。'
  return ''
}

function areAllSignaturesSaved(source: Record<SignatureKey, boolean>) {
  return !!source.applicant && !!source.venueOps
}

function returnSignaturesSatisfied(venue: NormalizedVenue) {
  return areAllSignaturesSaved(returnSignatureSaved.value[venue.venueId] || blankSignatureSaved())
}

function activeSavingKey(mode: HandoverMode, venueId: string) {
  const prefix = `${mode}:${venueId}:`
  return savingSignature.value?.startsWith(prefix) ? savingSignature.value.slice(prefix.length) : null
}

function saveSignature(mode: HandoverMode, venueId: string, key: SignatureKey) {
  if (readOnly.value) return
  const currentSignatures = mode === 'return' ? returnSignatures.value : signatures.value
  const currentSaved = mode === 'return' ? returnSignatureSaved.value : signatureSaved.value
  if (currentSaved[venueId]?.[key] || !currentSignatures[venueId]?.[key]) return
  pendingSignature.value = { mode, venueId, key }
}

function closeSignatureConfirm() {
  if (savingSignature.value) return
  pendingSignature.value = null
}

async function confirmSaveSignature() {
  const pending = pendingSignature.value
  if (readOnly.value || !pending) return

  const venue = venues.value.find(item => item.venueId === pending.venueId)
  const currentSignatures = pending.mode === 'return' ? returnSignatures.value : signatures.value
  const currentSaved = pending.mode === 'return' ? returnSignatureSaved.value : signatureSaved.value
  const currentSavedAt = pending.mode === 'return' ? returnSignatureSavedAt.value : signatureSavedAt.value
  if (!venue || currentSaved[pending.venueId]?.[pending.key] || !currentSignatures[pending.venueId]?.[pending.key]) {
    pendingSignature.value = null
    return
  }

  savingSignature.value = `${pending.mode}:${pending.venueId}:${pending.key}`
  saveError.value = ''
  const savedAt = toTaipeiTimestamp()

  const nextSaved = {
    ...(currentSaved[pending.venueId] || blankSignatureSaved()),
    [pending.key]: true,
  }
  const nextSavedAt = {
    ...(currentSavedAt[pending.venueId] || blankSignatureSavedAt()),
    [pending.key]: savedAt,
  }

  try {
    if (pending.mode === 'return') {
      await persistVenueReturn(venue, {
        signatureSaved: nextSaved,
        signatureSavedAt: nextSavedAt,
        completed: false,
      })
    }
    else {
      await persistVenue(venue, {
        signatureSaved: nextSaved,
        signatureSavedAt: nextSavedAt,
        completed: false,
      })
    }
    currentSaved[pending.venueId] = nextSaved
    currentSavedAt[pending.venueId] = nextSavedAt
    pendingSignature.value = null
    signatureSuccess.value = pending
    await refresh()
  }
  catch (err: any) {
    const stage = pending.mode === 'return' ? '點回' : '點交'
    saveError.value = inlineApiErrorMessage(err, `${stage}${signatureLabel(pending.key)}簽名儲存失敗`)
  }
  finally {
    savingSignature.value = null
  }
}

function closeSignatureSuccess() {
  signatureSuccess.value = null
}

function closeSaveSuccess() {
  saveSuccess.value = ''
}

async function saveVenue(venue: NormalizedVenue) {
  if (!canSave(venue)) return

  submittingVenueId.value = venue.venueId
  saveError.value = ''
  saveSuccess.value = ''

  try {
    await persistVenue(venue, {
      completed: venue.hasEquipment,
    })
    saveSuccess.value = `${venue.venueName} 場地設備點交已完成`
    await refresh()
  }
  catch (err: any) {
    saveError.value = inlineApiErrorMessage(err, '點交資料儲存失敗')
  }
  finally {
    submittingVenueId.value = null
  }
}

async function saveVenueReturn(venue: NormalizedVenue) {
  if (!canSaveReturn(venue)) return

  submittingReturnVenueId.value = venue.venueId
  saveError.value = ''
  saveSuccess.value = ''

  try {
    await persistVenueReturn(venue, { completed: true })
    saveSuccess.value = `${venue.venueName} 場地點回已完成`
    await refresh()
  }
  catch (err: any) {
    saveError.value = inlineApiErrorMessage(err, '點回資料儲存失敗')
  }
  finally {
    submittingReturnVenueId.value = null
  }
}

async function persistVenue(
  venue: NormalizedVenue,
  overrides: {
    completed?: boolean
    signatureSaved?: Record<SignatureKey, boolean>
    signatureSavedAt?: Record<SignatureKey, string | null>
  } = {},
) {
  const venueSignatures = signatures.value[venue.venueId] || blankSignatures()
  const venueSignatureSaved = overrides.signatureSaved || signatureSaved.value[venue.venueId] || blankSignatureSaved()
  const venueSignatureSavedAt = overrides.signatureSavedAt || signatureSavedAt.value[venue.venueId] || blankSignatureSavedAt()

  return await $fetch(props.apiPath, {
    method: 'POST',
    body: {
      venues: [{
        venueId: venue.venueId,
        venueName: venue.venueName,
        mode: 'handover',
        venueItemsConfirmed: !!confirmed.value[venue.venueId],
        cleanupConfirmed: !!venue.handover?.cleanupConfirmed,
        otherNotes: notes.value[venue.venueId] || '',
        timestamp: toTaipeiTimestamp(),
        equipmentHandoverSheet: {
          version: 1,
          completed: overrides.completed ?? !!venue.equipmentHandoverSheet?.completed,
          items: venue.equipment,
          signatures: venueSignatures,
          signatureSaved: venueSignatureSaved,
          signatureSavedAt: venueSignatureSavedAt,
        },
      }],
    },
  })
}

async function persistVenueReturn(
  venue: NormalizedVenue,
  overrides: {
    completed?: boolean
    signatureSaved?: Record<SignatureKey, boolean>
    signatureSavedAt?: Record<SignatureKey, string | null>
  } = {},
) {
  const completed = overrides.completed ?? !!cleanupConfirmed.value[venue.venueId]
  const venueSignatures = returnSignatures.value[venue.venueId] || blankSignatures()
  const venueSignatureSaved = overrides.signatureSaved || returnSignatureSaved.value[venue.venueId] || blankSignatureSaved()
  const venueSignatureSavedAt = overrides.signatureSavedAt || returnSignatureSavedAt.value[venue.venueId] || blankSignatureSavedAt()

  return await $fetch(props.apiPath, {
    method: 'POST',
    body: {
      venues: [{
        venueId: venue.venueId,
        venueName: venue.venueName,
        mode: 'return',
        cleanupConfirmed: completed,
        otherNotes: returnNotes.value[venue.venueId] || '',
        timestamp: toTaipeiTimestamp(),
        equipmentHandoverSheet: {
          version: 1,
          completed,
          items: venue.equipment,
          signatures: venueSignatures,
          signatureSaved: venueSignatureSaved,
          signatureSavedAt: venueSignatureSavedAt,
        },
      }],
    },
  })
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '-'
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <NuxtLink
        :to="backTo"
        class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <LucideArrowLeft class="h-4 w-4" />
        返回活動詳情
      </NuxtLink>
      <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold text-gray-900">
            場地設備點交／點回
          </h1>
          <p class="mt-1 text-sm text-gray-500">
            {{ activityName }} · {{ organizationName }}
          </p>
        </div>
        <span class="inline-flex w-fit rounded-md bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-700">
          {{ venues.length }} 個場地 · {{ totalEquipmentCount }} 筆設備
        </span>
      </div>
    </div>

    <div
      v-if="isLoading"
      class="flex justify-center py-12"
    >
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <p
      v-if="error"
      class="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
    >
      設備點交資料暫時無法載入，已先顯示活動申請場地。
    </p>

    <p
      v-if="saveError"
      class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
    >
      {{ saveError }}
    </p>

    <div
      v-if="!isLoading && venues.length"
      class="space-y-6"
    >
      <section
        v-for="venue in venues"
        :key="venue.venueId"
        class="rounded-lg border border-gray-200 bg-white shadow-sm"
      >
        <div class="border-b border-gray-100 p-5">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-lg font-semibold text-gray-900">
                  {{ venue.venueName }}
                </h2>
                <span
                  v-if="venue.hasEquipment && applicantHandoverSignedAt(venue)"
                  class="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700"
                >
                  申請單位已於 <strong>{{ formatDateTime(applicantHandoverSignedAt(venue)) }}</strong> 完成點交
                </span>
                <span v-else-if="venue.hasEquipment && isHandoverCompleted(venue)" class="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">
                  已完成點交
                </span>
                <span
                  v-if="venue.hasEquipment && applicantReturnSignedAt(venue)"
                  class="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700"
                >
                  申請單位已於 <strong>{{ formatDateTime(applicantReturnSignedAt(venue)) }}</strong> 完成點回
                </span>
                <span v-else-if="venue.hasEquipment && isReturnCompleted(venue)" class="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">
                  已完成點回
                </span>
              </div>
            </div>
            <div v-if="venue.hasEquipment" class="flex flex-wrap gap-2">
              <span class="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
                {{ venue.equipment.length }} 筆設備
              </span>
              <span class="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                點回需活動單位、場務單位簽名
              </span>
            </div>
          </div>
        </div>

        <div class="space-y-5 p-5">
          <div>
            <h3 class="text-sm font-semibold text-gray-900">
              場地設備點交
            </h3>
            <p class="mt-1 text-xs text-gray-500">
              進場前確認設備清單、數量與雙方簽名。
            </p>
          </div>

          <button
            v-if="venue.hasEquipment"
            type="button"
            class="flex w-full items-center justify-between rounded-lg border border-gray-200 px-4 py-3 text-left transition-colors hover:bg-gray-50"
            @click="expanded[venue.venueId] = !expanded[venue.venueId]"
          >
            <span class="inline-flex items-center gap-2 text-sm font-medium text-gray-800">
              <LucidePackage class="h-4 w-4 text-teal-600" />
              設備清單
            </span>
            <LucideChevronDown
              class="h-4 w-4 text-gray-400 transition-transform"
              :class="{ 'rotate-180': expanded[venue.venueId] }"
            />
          </button>
          <p
            v-else
            class="rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-500"
          >
            此場地無設備點交需求
          </p>

          <div
            v-if="venue.hasEquipment && expanded[venue.venueId]"
            class="overflow-hidden rounded-lg border border-gray-200"
          >
            <table
              v-if="venue.equipment.length"
              class="w-full text-sm"
            >
              <thead class="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th class="px-3 py-2 font-medium">
                    設備名稱
                  </th>
                  <th class="px-3 py-2 font-medium">
                    尺寸
                  </th>
                  <th class="px-3 py-2 text-right font-medium">
                    數量
                  </th>
                  <th class="px-3 py-2 font-medium">
                    單位
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100">
                <tr
                  v-for="item in venue.equipment"
                  :key="item.id"
                >
                  <td class="px-3 py-2 font-medium text-gray-800">
                    {{ item.name }}
                  </td>
                  <td class="px-3 py-2 text-gray-600">
                    {{ item.dimensions || '-' }}
                  </td>
                  <td class="px-3 py-2 text-right text-gray-700">
                    {{ item.quantity }}
                  </td>
                  <td class="px-3 py-2 text-gray-600">
                    {{ item.unit || '-' }}
                  </td>
                </tr>
              </tbody>
            </table>
            <p
              v-else
              class="bg-gray-50 px-3 py-4 text-sm text-gray-500"
            >
              此場地目前沒有設備資料
            </p>
          </div>

          <div
            v-if="venue.hasEquipment"
            class="space-y-3"
          >
            <h3 class="text-sm font-semibold text-gray-900">
              點交簽名
            </h3>
            <UnitSignatureSet
              v-model="signatures[venue.venueId]"
              :units="signatureUnits"
              :disabled="readOnly"
              :saved-signatures="signatureSaved[venue.venueId]"
              :saved-at="signatureSavedAt[venue.venueId]"
              :saving-key="activeSavingKey('handover', venue.venueId)"
              @save-signature="saveSignature('handover', venue.venueId, $event)"
            />
          </div>

          <div v-if="venue.hasEquipment">
            <label class="mb-2 block text-sm font-medium text-gray-700">其它點交事項</label>
            <input
              v-model="notes[venue.venueId]"
              type="text"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 read-only:bg-gray-50 read-only:text-gray-500"
              :placeholder="readOnly ? undefined : '請輸入其它點交事項...'"
              :readonly="readOnly || isHandoverCompleted(venue)"
            />
          </div>

          <label
            v-if="venue.hasEquipment"
            :for="`handover-confirmed-${venue.venueId}`"
            class="flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-colors"
            :class="confirmed[venue.venueId] ? 'border-teal-200 bg-teal-50/50' : 'border-amber-200 bg-amber-50/50 hover:bg-amber-50'"
          >
            <input
              :id="`handover-confirmed-${venue.venueId}`"
              v-model="confirmed[venue.venueId]"
              type="checkbox"
              class="mt-0.5 size-5 shrink-0 cursor-pointer rounded border-amber-300 text-teal-700 focus:ring-2 focus:ring-teal-500"
              :disabled="readOnly || isHandoverCompleted(venue)"
            />
            <span class="min-w-0">
              <span class="block text-sm font-semibold text-gray-900">
                完成場地設備點交確認
                <span class="text-red-600">*</span>
              </span>
              <span v-if="!readOnly" class="mt-1 block text-xs text-gray-600">
                確認場地狀態與設備清單、數量皆正確後勾選，才能儲存點交作業
              </span>
            </span>
          </label>

          <button
            v-if="venue.hasEquipment && !readOnly && !isHandoverCompleted(venue)"
            type="button"
            class="inline-flex w-full items-center justify-center rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            :disabled="!canSave(venue) || submittingVenueId === venue.venueId"
            @click="saveVenue(venue)"
          >
            <LucideLoader2
              v-if="submittingVenueId === venue.venueId"
              class="mr-2 h-4 w-4 animate-spin"
            />
            儲存此場地點交
          </button>
          <p
            v-if="venue.hasEquipment && !readOnly && !isHandoverCompleted(venue) && saveDisabledReason(venue)"
            class="text-sm text-amber-700"
          >
            {{ saveDisabledReason(venue) }}
          </p>

          <template v-if="canStartReturn(venue)">
            <div class="space-y-3 border-t border-gray-100 pt-5">
              <div>
                <h3 class="text-sm font-semibold text-gray-900">
                  場地點回及簽名
                </h3>
                <p v-if="!readOnly" class="mt-1 text-xs text-gray-500">
                  撤場後確認清潔、設備功能與損毀異常狀況，並完成雙方點回簽名。活動單位及場務單位皆須逐一儲存簽名，完成後才能進行最終確認。
                </p>
              </div>
              <UnitSignatureSet
                v-model="returnSignatures[venue.venueId]"
                :units="signatureUnits"
                :disabled="readOnly || isReturnCompleted(venue)"
                :saved-signatures="returnSignatureSaved[venue.venueId]"
                :saved-at="returnSignatureSavedAt[venue.venueId]"
                :saving-key="activeSavingKey('return', venue.venueId)"
                @save-signature="saveSignature('return', venue.venueId, $event)"
              />
            </div>

            <label
              :for="`return-confirmed-${venue.venueId}`"
              class="flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-colors"
              :class="[
                cleanupConfirmed[venue.venueId] ? 'border-teal-200 bg-teal-50/50' : 'border-amber-200 bg-amber-50/50 hover:bg-amber-50',
                !isReturnCompleted(venue) && !returnSignaturesSatisfied(venue) ? 'cursor-not-allowed opacity-60' : '',
              ]"
            >
              <input
                :id="`return-confirmed-${venue.venueId}`"
                v-model="cleanupConfirmed[venue.venueId]"
                type="checkbox"
                class="mt-0.5 size-5 shrink-0 cursor-pointer rounded border-amber-300 text-teal-700 focus:ring-2 focus:ring-teal-500"
                :disabled="readOnly || isReturnCompleted(venue) || !returnSignaturesSatisfied(venue)"
              />
              <span class="min-w-0">
                <span class="block text-sm font-semibold text-gray-900">
                  完成場地點回確認
                  <span class="text-red-600">*</span>
                </span>
                <span v-if="!readOnly" class="mt-1 block text-xs text-gray-600">
                  雙方點回簽名皆已儲存，且場地已完成清潔、設備功能正常，無損毀異常狀況
                </span>
              </span>
            </label>

            <div>
              <label class="mb-2 block text-sm font-medium text-gray-700">其它點回事項</label>
              <input
                v-model="returnNotes[venue.venueId]"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 read-only:bg-gray-50 read-only:text-gray-500"
                :placeholder="readOnly ? undefined : '請輸入其它點回事項...'"
                :readonly="readOnly || isReturnCompleted(venue)"
              />
            </div>

            <button
              v-if="!readOnly && !isReturnCompleted(venue)"
              type="button"
              class="inline-flex w-full items-center justify-center rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              :disabled="!canSaveReturn(venue) || submittingReturnVenueId === venue.venueId"
              @click="saveVenueReturn(venue)"
            >
              <LucideLoader2
                v-if="submittingReturnVenueId === venue.venueId"
                class="mr-2 h-4 w-4 animate-spin"
              />
              儲存此場地點回
            </button>
            <p
              v-if="!readOnly && !isReturnCompleted(venue) && returnDisabledReason(venue)"
              class="text-sm text-amber-700"
            >
              {{ returnDisabledReason(venue) }}
            </p>
          </template>
        </div>
      </section>
    </div>

    <p
      v-else-if="!isLoading"
      class="rounded-lg border border-gray-200 bg-white px-4 py-8 text-center text-sm text-gray-500"
    >
      尚無申請場地資料
    </p>

    <div
      v-if="!readOnly && pendingSignature"
      class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/45 p-4"
      role="dialog"
      aria-modal="true"
      @keydown.esc="closeSignatureConfirm"
    >
      <div class="w-full max-w-md rounded-lg bg-white shadow-xl">
        <div class="border-b border-gray-100 px-5 py-4">
          <h2 class="text-lg font-semibold text-gray-900">
            確認儲存簽名
          </h2>
        </div>

        <div class="space-y-3 px-5 py-4 text-sm text-gray-700">
          <p>
            請確認「{{ pendingSignatureLabel }}」簽名是否正確。
          </p>
          <p class="font-medium text-red-700">
            儲存成功後不得清除或重新簽名。
          </p>
        </div>

        <div class="flex justify-end gap-2 border-t border-gray-100 px-5 py-4">
          <button
            type="button"
            :disabled="!!savingSignature"
            class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            @click="closeSignatureConfirm"
          >
            取消
          </button>
          <button
            type="button"
            :disabled="!!savingSignature"
            class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            @click="confirmSaveSignature"
          >
            <LucideLoader2
              v-if="savingSignature"
              class="h-4 w-4 animate-spin"
            />
            <LucideSave
              v-else
              class="h-4 w-4"
            />
            確認儲存
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="signatureSuccess"
      class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/45 p-4"
      role="dialog"
      aria-modal="true"
      @keydown.esc="closeSignatureSuccess"
    >
      <div class="w-full max-w-md rounded-lg bg-white shadow-xl">
        <div class="border-b border-gray-100 px-5 py-4">
          <h2 class="text-lg font-semibold text-gray-900">
            簽名已儲存
          </h2>
        </div>

        <div class="space-y-3 px-5 py-4 text-sm text-gray-700">
          <p>
            「{{ signatureSuccessLabel }}」簽名已正確儲存。
          </p>
          <p class="text-gray-500">
            上傳時間：{{ formatDateTime(signatureSuccessSavedAt) }}
          </p>
        </div>

        <div class="flex justify-end border-t border-gray-100 px-5 py-4">
          <button
            type="button"
            class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            @click="closeSignatureSuccess"
          >
            確定
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="saveSuccess"
      class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/45 p-4"
      role="dialog"
      aria-modal="true"
      @keydown.esc="closeSaveSuccess"
    >
      <div class="w-full max-w-md rounded-lg bg-white shadow-xl">
        <div class="border-b border-gray-100 px-5 py-4">
          <h2 class="text-lg font-semibold text-gray-900">
            作業已完成
          </h2>
        </div>

        <div class="px-5 py-4 text-sm text-gray-700">
          {{ saveSuccess }}
        </div>

        <div class="flex justify-end border-t border-gray-100 px-5 py-4">
          <button
            type="button"
            class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            @click="closeSaveSuccess"
          >
            確定
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
