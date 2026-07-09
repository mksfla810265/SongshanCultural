<script setup lang="ts">
import { getVenueById } from '~~/shared/constants/venues'

type SignatureKey = 'applicant' | 'operations' | 'venueOps'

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
  equipmentHandoverSheet?: {
    completed?: boolean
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
  equipmentHandoverSheet?: HandoverVenue['equipmentHandoverSheet']
  signatures?: HandoverVenue['signatures']
}

const props = defineProps<{
  activityId: string
  apiPath: string
  backTo: string | Record<string, any>
}>()

const signatureKeys: SignatureKey[] = ['applicant', 'operations', 'venueOps']
const signatureUnits = [
  { key: 'applicant', label: '活動單位' },
  { key: 'operations', label: '維運單位' },
  { key: 'venueOps', label: '場務單位' },
]

const { data, status, error, refresh } = useFetch<HandoverPayload>(() => props.apiPath)
const { data: activity, status: activityStatus } = useFetch<ActivityDetail>(
  computed(() => `/api/admin/venue-ops/activities/${props.activityId}`),
)

const expanded = ref<Record<string, boolean>>({})
const confirmed = ref<Record<string, boolean>>({})
const cleanupConfirmed = ref<Record<string, boolean>>({})
const notes = ref<Record<string, string>>({})
const signatures = ref<Record<string, Record<SignatureKey, string>>>({})
const signatureSaved = ref<Record<string, Record<SignatureKey, boolean>>>({})
const signatureSavedAt = ref<Record<string, Record<SignatureKey, string | null>>>({})
const submittingVenueId = ref<string | null>(null)
const savingSignature = ref<string | null>(null)
const pendingSignature = ref<{ venueId: string, key: SignatureKey } | null>(null)
const signatureSuccess = ref<{ venueId: string, key: SignatureKey } | null>(null)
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

      expanded.value[venueId] ??= venue.hasEquipment
      confirmed.value[venueId] = !!venue.handover?.venueItemsConfirmed
      cleanupConfirmed.value[venueId] = !!venue.handover?.cleanupConfirmed
      notes.value[venueId] = venue.handover?.otherNotes || ''
      signatures.value[venueId] = nextSignatures
      signatureSaved.value[venueId] = nextSaved
      signatureSavedAt.value[venueId] = normalizeSignatureSavedAt(
        venue.equipmentHandoverSheet?.signatureSavedAt,
        nextSignatures,
        venue.handover?.timestamp,
        !!venue.equipmentHandoverSheet?.completed,
      )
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
  return signatureSavedAt.value[signatureSuccess.value.venueId]?.[signatureSuccess.value.key] ?? null
})

function mergeVenues(payload?: HandoverPayload | null, activityDetail?: ActivityDetail | null) {
  const byId = new Map<string, HandoverVenue>()

  for (const venue of payload?.venues ?? []) {
    if (!venue?.venueId) continue
    byId.set(venue.venueId, venue)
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
    const equipment = normalizeEquipment(source?.equipment)

    return {
      venueId,
      venueName: source?.venueName || getVenueById(venueId)?.name || venueId,
      hasEquipment: equipment.length > 0,
      requiresSignatures: equipment.length > 0,
      equipment,
      handover: source?.handover ?? null,
      equipmentHandoverSheet: source?.equipmentHandoverSheet ?? null,
      signatures: source?.signatures,
    }
  })
}

function normalizeVenueIds(values: Array<string | null | undefined>) {
  return Array.from(new Set(values.map(value => value?.trim()).filter((value): value is string => !!value)))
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
    operations: '',
    venueOps: '',
  }
}

function blankSignatureSaved(): Record<SignatureKey, boolean> {
  return {
    applicant: false,
    operations: false,
    venueOps: false,
  }
}

function blankSignatureSavedAt(): Record<SignatureKey, string | null> {
  return {
    applicant: null,
    operations: null,
    venueOps: null,
  }
}

function normalizeSignatures(source?: Partial<Record<SignatureKey, string>>) {
  return {
    applicant: source?.applicant || '',
    operations: source?.operations || '',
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
      operations: true,
      venueOps: true,
    }
  }

  return {
    applicant: !!source?.applicant || !!currentSignatures.applicant,
    operations: !!source?.operations || !!currentSignatures.operations,
    venueOps: !!source?.venueOps || !!currentSignatures.venueOps,
  }
}

function normalizeSignatureSavedAt(
  source: Partial<Record<SignatureKey, string | null>> | undefined,
  currentSignatures: Record<SignatureKey, string>,
  fallbackAt: string | null | undefined,
  completed: boolean,
) {
  const fallback = fallbackAt || new Date().toISOString()
  const empty = blankSignatureSavedAt()

  for (const key of signatureKeys) {
    empty[key] = source?.[key] || (currentSignatures[key] ? fallback : null)
  }

  return empty
}

function signatureLabel(key: string) {
  const labels: Record<string, string> = {
    applicant: '活動單位',
    operations: '維運單位',
    venueOps: '場務單位',
  }
  return labels[key] || key
}

function canSave(venue: NormalizedVenue) {
  if (!confirmed.value[venue.venueId]) return false
  if (!venue.hasEquipment) return true

  return areAllSignaturesSaved(signatureSaved.value[venue.venueId] || blankSignatureSaved())
}

function areAllSignaturesSaved(source: Record<SignatureKey, boolean>) {
  return !!source.applicant && !!source.operations && !!source.venueOps
}

function saveSignature(venueId: string, key: SignatureKey) {
  if (signatureSaved.value[venueId]?.[key] || !signatures.value[venueId]?.[key]) return
  pendingSignature.value = { venueId, key }
}

function closeSignatureConfirm() {
  if (savingSignature.value) return
  pendingSignature.value = null
}

async function confirmSaveSignature() {
  const pending = pendingSignature.value
  if (!pending) return

  const venue = venues.value.find(item => item.venueId === pending.venueId)
  if (!venue || signatureSaved.value[pending.venueId]?.[pending.key] || !signatures.value[pending.venueId]?.[pending.key]) {
    pendingSignature.value = null
    return
  }

  savingSignature.value = `${pending.venueId}:${pending.key}`
  saveError.value = ''
  const savedAt = new Date().toISOString()

  const nextSaved = {
    ...(signatureSaved.value[pending.venueId] || blankSignatureSaved()),
    [pending.key]: true,
  }
  const nextSavedAt = {
    ...(signatureSavedAt.value[pending.venueId] || blankSignatureSavedAt()),
    [pending.key]: savedAt,
  }

  try {
    await persistVenue(venue, {
      signatureSaved: nextSaved,
      signatureSavedAt: nextSavedAt,
      completed: false,
    })
    signatureSaved.value[pending.venueId] = nextSaved
    signatureSavedAt.value[pending.venueId] = nextSavedAt
    pendingSignature.value = null
    signatureSuccess.value = pending
    await refresh()
  }
  catch (err: any) {
    saveError.value = err?.data?.message || err?.message || `${signatureLabel(pending.key)}簽名儲存失敗`
  }
  finally {
    savingSignature.value = null
  }
}

function closeSignatureSuccess() {
  signatureSuccess.value = null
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
    saveSuccess.value = `${venue.venueName} 點交資料已儲存`
    await refresh()
  }
  catch (err: any) {
    saveError.value = err?.data?.message || err?.message || '點交資料儲存失敗'
  }
  finally {
    submittingVenueId.value = null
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
        venueItemsConfirmed: !!confirmed.value[venue.venueId],
        cleanupConfirmed: !!cleanupConfirmed.value[venue.venueId],
        otherNotes: notes.value[venue.venueId] || '',
        timestamp: new Date().toISOString(),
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

function formatDateTime(value: string | null | undefined) {
  if (!value) return '-'
  return new Intl.DateTimeFormat('zh-TW', {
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
            場地設備點交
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
    <p
      v-if="saveSuccess"
      class="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700"
    >
      {{ saveSuccess }}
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
            <div>
              <h2 class="text-lg font-semibold text-gray-900">
                {{ venue.venueName }}
              </h2>
              <p class="mt-1 text-sm text-gray-500">
                {{ venue.venueId }}
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <span class="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
                {{ venue.equipment.length }} 筆設備
              </span>
              <span
                v-if="venue.requiresSignatures"
                class="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700"
              >
                需三方簽名
              </span>
            </div>
          </div>
        </div>

        <div class="space-y-5 p-5">
          <FormChecklistItem
            v-model="confirmed[venue.venueId]"
            label="已確認場地與設備數量狀態"
            description="依活動申請場地逐項確認場地內設備"
          />

          <button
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

          <div
            v-if="expanded[venue.venueId]"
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
              :saved-signatures="signatureSaved[venue.venueId]"
              :saved-at="signatureSavedAt[venue.venueId]"
              :saving-key="savingSignature?.startsWith(`${venue.venueId}:`) ? savingSignature.split(':')[1] : null"
              @save-signature="saveSignature(venue.venueId, $event)"
            />
          </div>

          <FormChecklistItem
            v-model="cleanupConfirmed[venue.venueId]"
            label="場地完成清潔、設備功能正常，無損毀異常狀況"
            description="點回時確認清潔與設備狀態"
          />

          <div>
            <label class="mb-2 block text-sm font-medium text-gray-700">其它點交事項</label>
            <input
              v-model="notes[venue.venueId]"
              type="text"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="請輸入其它點交事項..."
            />
          </div>

          <button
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
      v-if="pendingSignature"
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
  </div>
</template>
