<script setup lang="ts">
import { getVenueById, normalizeVenueId } from '~~/shared/constants/venues'
import {
  calculateSmallEquipmentAmps,
  calculateSmallEquipmentTotalAmps,
  formatAmps,
  resolveSmallEquipmentPower,
} from '~~/shared/utils/electricity-equipment'
import { handleCaseClosureLockedError } from '~/utils/apiError'

definePageMeta({ layout: 'admin' })

interface ActivityAttachment {
  id: string
  fileId?: string
  name: string
  missing?: boolean
}

interface ActivityDetail {
  activityName?: string | null
  organizationName?: string | null
  venueName?: string | null
  venueIds?: string[] | null
  attachments?: ActivityAttachment[]
}

interface ApplicantPowerEstimate {
  key?: string | null
  venueId?: string | null
  venueName?: string | null
  phaseR?: number | null
  phaseS?: number | null
  phaseT?: number | null
}

interface ApplicantEquipment {
  name?: string | null
  quantity?: number | null
  wattage?: number | null
  voltage?: number | null
  powerSpec?: string | null
  notes?: string | null
}

interface ApplicantElectricity {
  needsElectricity?: boolean | null
  electricianName?: string | null
  electricianPhone?: string | null
  electricianLicenseFileId?: string | null
  estimatedPowerAmps?: number | null
  maxBreakerSpec?: string | null
  phaseR?: number | null
  phaseS?: number | null
  phaseT?: number | null
  powerEstimates?: ApplicantPowerEstimate[] | null
  needs24Hour?: boolean | null
  has24HourBreaker?: boolean | null
  equipment24Hour?: string | null
  needsOutdoorPower?: boolean | null
  hasOutdoorBreakerAndRCD?: boolean | null
  outdoorEquipment?: string | null
  smallEquipmentOnly?: boolean | null
  smallEquipmentList?: ApplicantEquipment[] | null
}

interface PowerRecord {
  id: string
  mode: 'connect' | 'disconnect'
  electricianSignature?: string | null
  facilitySignature?: string | null
  applicantSignature?: string | null
  managementSignature?: string | null
  timestamp?: string | null
}

interface PowerEstimateGroup {
  venueId: string
  venueName: string
  estimate: ApplicantPowerEstimate | null
}

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)
const notificationStore = useNotificationStore()
const missingText = '申請單位無填寫'

const { data: activity, status: activityStatus, error: activityError } = useFetch<ActivityDetail>(
  computed(() => `/api/admin/venue-ops/activities/${activityId.value}`),
)
const { data: electricity, status: electricityStatus, error: electricityError } = useFetch<ApplicantElectricity | null>(
  computed(() => `/api/applications/${activityId.value}/electricity`),
)
const {
  data: powerRecords,
  status: powerStatus,
  error: powerError,
  refresh: refreshPowerRecords,
} = useFetch<PowerRecord[]>(
  computed(() => `/api/admin/venue-ops/${activityId.value}/power`),
  { default: () => [] },
)

const electricianSignature = ref('')
const facilitySignature = ref('')
const applicantSignature = ref('')
const managementSignature = ref('')
const disconnectElectricianSignature = ref('')
const disconnectFacilitySignature = ref('')
const submitting = ref(false)
const activeTab = ref<'connect' | 'disconnect' | 'shared'>('connect')

const connectRecord = computed(() => powerRecords.value.find(record => record.mode === 'connect'))
const disconnectRecord = computed(() => powerRecords.value.find(record => record.mode === 'disconnect'))

watch(connectRecord, (record) => {
  if (!record) return
  electricianSignature.value = record.electricianSignature ?? ''
  facilitySignature.value = record.facilitySignature ?? ''
  applicantSignature.value = record.applicantSignature ?? ''
  managementSignature.value = record.managementSignature ?? ''
}, { immediate: true })

watch(disconnectRecord, (record) => {
  if (!record) return
  disconnectElectricianSignature.value = record.electricianSignature ?? ''
  disconnectFacilitySignature.value = record.facilitySignature ?? ''
}, { immediate: true })

function hasValue(value: unknown) {
  return value !== undefined
    && value !== null
    && (typeof value !== 'string' || value.trim() !== '')
}

function displayValue(value: unknown, suffix = '') {
  if (!hasValue(value)) return missingText
  return `${String(value).trim()}${suffix}`
}

function displayChoice(value: boolean | null | undefined, yes: string, no: string) {
  if (value === true) return yes
  if (value === false) return no
  return missingText
}

function attachmentDownloadUrl(fileId: string) {
  return `/api/files/${encodeURIComponent(fileId)}/download`
}

const requestedVenueIds = computed(() => [
  ...new Set(
    (activity.value?.venueIds ?? [])
      .map(venueId => normalizeVenueId(venueId))
      .filter(Boolean),
  ),
])

const activityVenueText = computed(() => {
  const names = requestedVenueIds.value.map(venueId => getVenueById(venueId)?.name || venueId)
  return names.length ? names.join('、') : activity.value?.venueName || missingText
})

const powerEstimates = computed(() =>
  Array.isArray(electricity.value?.powerEstimates) ? electricity.value.powerEstimates : [],
)

const powerEstimateGroups = computed<PowerEstimateGroup[]>(() => {
  const groups = new Map<string, PowerEstimateGroup>()

  requestedVenueIds.value.forEach((venueId) => {
    groups.set(venueId, {
      venueId,
      venueName: getVenueById(venueId)?.name || venueId,
      estimate: null,
    })
  })

  powerEstimates.value.forEach((estimate) => {
    const venueId = normalizeVenueId(estimate.venueId?.trim() || 'unknown')
    const existing = groups.get(venueId)
    if (existing) {
      existing.estimate ??= estimate
      return
    }

    groups.set(venueId, {
      venueId,
      venueName: estimate.venueName?.trim() || estimate.venueId?.trim() || missingText,
      estimate,
    })
  })

  return [...groups.values()]
})

const smallEquipment = computed(() =>
  Array.isArray(electricity.value?.smallEquipmentList) ? electricity.value.smallEquipmentList : [],
)
const smallEquipmentTotalAmps = computed(() => calculateSmallEquipmentTotalAmps(smallEquipment.value))

function displayEquipmentPower(equipment: ApplicantEquipment, field: 'wattage' | 'voltage') {
  const power = resolveSmallEquipmentPower(equipment)
  return displayValue(power[field], field === 'wattage' ? ' W' : ' V')
}

function displayEquipmentAmps(equipment: ApplicantEquipment) {
  const amps = calculateSmallEquipmentAmps(equipment)
  return amps === null ? missingText : `${formatAmps(amps)} A`
}

const electricianLicenseAttachment = computed(() => {
  const fileId = electricity.value?.electricianLicenseFileId
  if (!fileId) return null
  return activity.value?.attachments?.find(attachment =>
    attachment.id === fileId || attachment.fileId === fileId,
  ) ?? null
})

const primaryPowerEstimate = computed(() => powerEstimates.value[0] ?? null)
const isLoading = computed(() =>
  activityStatus.value === 'pending'
  || electricityStatus.value === 'pending'
  || powerStatus.value === 'pending',
)
const loadError = computed(() => activityError.value || electricityError.value || powerError.value)
const connectSignaturesComplete = computed(() => Boolean(
  electricianSignature.value
  && facilitySignature.value,
))
const disconnectSignaturesComplete = computed(() => Boolean(
  disconnectElectricianSignature.value
  && disconnectFacilitySignature.value,
))
const sharedSignaturesComplete = computed(() => Boolean(
  applicantSignature.value
  && managementSignature.value,
))
const allSignaturesComplete = computed(() => Boolean(
  connectSignaturesComplete.value
  && disconnectSignaturesComplete.value
  && sharedSignaturesComplete.value,
))
const completedSignatureCount = computed(() => [
  electricianSignature.value,
  facilitySignature.value,
  disconnectElectricianSignature.value,
  disconnectFacilitySignature.value,
  applicantSignature.value,
  managementSignature.value,
].filter(Boolean).length)

async function handleSave() {
  if (!allSignaturesComplete.value || submitting.value) return

  submitting.value = true
  try {
    await $fetch(`/api/admin/venue-ops/${activityId.value}/power`, {
      method: 'POST',
      body: {
        mode: 'connect',
        electricianName: electricity.value?.electricianName ?? null,
        electricianPhone: electricity.value?.electricianPhone ?? null,
        phaseR: primaryPowerEstimate.value?.phaseR ?? electricity.value?.phaseR ?? null,
        phaseS: primaryPowerEstimate.value?.phaseS ?? electricity.value?.phaseS ?? null,
        phaseT: primaryPowerEstimate.value?.phaseT ?? electricity.value?.phaseT ?? null,
        needs24Hour: electricity.value?.needs24Hour === true,
        needsOutdoor: electricity.value?.needsOutdoorPower === true,
        electricianSignature: electricianSignature.value,
        facilitySignature: facilitySignature.value,
        applicantSignature: applicantSignature.value,
        managementSignature: managementSignature.value,
      },
    })

    await $fetch(`/api/admin/venue-ops/${activityId.value}/power`, {
      method: 'POST',
      body: {
        mode: 'disconnect',
        electricianSignature: disconnectElectricianSignature.value,
        facilitySignature: disconnectFacilitySignature.value,
      },
    })
    await refreshPowerRecords()
    notificationStore.add('success', '接拆電簽名已儲存', '六個簽名已全部完成儲存。')
  } catch (error: any) {
    if (handleCaseClosureLockedError(error)) return

    notificationStore.add('error', '儲存失敗', error?.data?.message ?? '接拆電簽名暫時無法儲存，請稍後再試。')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <header class="rounded-2xl border border-teal-100 bg-gradient-to-br from-white via-teal-50/40 to-sky-50/70 px-5 py-6 shadow-sm sm:px-7">
      <NuxtLink
        :to="`/admin/operations/${activityId}`"
        class="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-teal-700"
      >
        <LucideArrowLeft class="h-4 w-4" />
        返回活動詳情
      </NuxtLink>
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-teal-700">活動單位用電申請</p>
          <h1 class="mt-2 text-2xl font-bold text-slate-900">{{ activity?.activityName || '接拆電' }}</h1>
          <p class="mt-2 text-sm text-slate-500">{{ activity?.organizationName || missingText }}</p>
        </div>
        <div class="rounded-xl border border-white bg-white/80 px-4 py-3 shadow-sm">
          <p class="text-xs text-slate-400">使用場地</p>
          <p class="mt-1 text-sm font-semibold text-slate-800">{{ activityVenueText }}</p>
        </div>
      </div>
    </header>

    <section v-if="isLoading" class="rounded-2xl border border-slate-200 bg-white py-20 text-center shadow-sm">
      <LucideLoader2 class="mx-auto h-8 w-8 animate-spin text-teal-700" />
      <p class="mt-3 text-sm text-slate-500">正在載入活動單位申請資料</p>
    </section>

    <section v-else-if="loadError" class="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">
      <div class="flex items-start gap-3">
        <LucideCircleAlert class="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <h2 class="font-semibold">資料載入失敗</h2>
          <p class="mt-1 text-sm">目前無法取得活動單位用電資料或接拆電紀錄，請重新整理頁面。</p>
        </div>
      </div>
    </section>

    <template v-else>
      <section class="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div class="flex items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50">
            <LucideClipboardList class="h-5 w-5 text-teal-700" />
          </span>
          <div>
            <h2 class="font-bold text-slate-900">活動單位申請填寫資料</h2>
            <p class="mt-0.5 text-xs text-slate-500">以下內容直接取自活動單位送出的用電需求表</p>
          </div>
        </div>

        <div v-if="!electricity" class="px-6 py-12 text-center">
          <LucideFileQuestion class="mx-auto h-8 w-8 text-amber-500" />
          <p class="mt-3 font-semibold text-slate-800">活動單位尚未填寫用電資料</p>
        </div>

        <div v-else class="space-y-6 p-5 sm:p-6">
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p class="text-xs text-slate-500">是否需要用電</p>
              <p class="mt-2 font-bold text-slate-900">{{ displayChoice(electricity.needsElectricity, '是', '否') }}</p>
            </div>
            <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p class="text-xs text-slate-500">24 小時用電</p>
              <p class="mt-2 font-bold text-slate-900">{{ displayChoice(electricity.needs24Hour, '需要', '不需要') }}</p>
            </div>
            <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p class="text-xs text-slate-500">戶外用電</p>
              <p class="mt-2 font-bold text-slate-900">{{ displayChoice(electricity.needsOutdoorPower, '需要', '不需要') }}</p>
            </div>
            <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p class="text-xs text-slate-500">自備器材</p>
              <p class="mt-2 font-bold text-slate-900">{{ displayChoice(electricity.smallEquipmentOnly, '有', '無') }}</p>
            </div>
          </div>

          <div class="rounded-xl border border-slate-200">
            <div class="border-b border-slate-100 bg-slate-50 px-4 py-3">
              <h3 class="font-semibold text-slate-900">電氣技師資料</h3>
            </div>
            <dl class="grid gap-5 p-4 sm:grid-cols-3">
              <div>
                <dt class="text-xs text-slate-400">技師姓名</dt>
                <dd class="mt-1 text-sm font-semibold text-slate-800">{{ displayValue(electricity.electricianName) }}</dd>
              </div>
              <div>
                <dt class="text-xs text-slate-400">聯絡電話</dt>
                <dd class="mt-1 text-sm font-semibold text-slate-800">{{ displayValue(electricity.electricianPhone) }}</dd>
              </div>
              <div>
                <dt class="text-xs text-slate-400">證明文件</dt>
                <dd class="mt-1">
                  <a
                    v-if="electricity.electricianLicenseFileId && !electricianLicenseAttachment?.missing"
                    :href="attachmentDownloadUrl(electricity.electricianLicenseFileId)"
                    class="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-900"
                  >
                    <LucideFileDown class="h-4 w-4" />
                    {{ electricianLicenseAttachment?.name || '下載證明文件' }}
                  </a>
                  <span v-else class="text-sm font-semibold text-amber-700">{{ missingText }}</span>
                </dd>
              </div>
            </dl>
          </div>

          <div class="rounded-xl border border-slate-200">
            <div class="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
              <div>
                <h3 class="font-semibold text-slate-900">場地預估用電量</h3>
                <p class="mt-0.5 text-xs text-slate-500">R、S、T 相，單位為安培（A）</p>
              </div>
              <span class="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-500">{{ powerEstimateGroups.length }} 個場地</span>
            </div>
            <div class="space-y-3 p-4">
              <div
                v-for="group in powerEstimateGroups"
                :key="group.venueId"
                class="rounded-xl border border-slate-200 p-4"
              >
                <h4 class="text-sm font-bold text-slate-900">{{ group.venueName }}</h4>
                <dl class="mt-3 grid gap-3 sm:grid-cols-3">
                  <div class="rounded-lg bg-teal-50 p-3">
                    <dt class="text-xs text-teal-700">R 相</dt>
                    <dd class="mt-1 font-bold text-slate-900">{{ displayValue(group.estimate?.phaseR, ' A') }}</dd>
                  </div>
                  <div class="rounded-lg bg-sky-50 p-3">
                    <dt class="text-xs text-sky-700">S 相</dt>
                    <dd class="mt-1 font-bold text-slate-900">{{ displayValue(group.estimate?.phaseS, ' A') }}</dd>
                  </div>
                  <div class="rounded-lg bg-amber-50 p-3">
                    <dt class="text-xs text-amber-700">T 相</dt>
                    <dd class="mt-1 font-bold text-slate-900">{{ displayValue(group.estimate?.phaseT, ' A') }}</dd>
                  </div>
                </dl>
              </div>
              <p v-if="!powerEstimateGroups.length" class="py-5 text-center text-sm text-amber-700">{{ missingText }}</p>
            </div>
          </div>

          <div class="grid gap-4 lg:grid-cols-2">
            <div class="rounded-xl border border-slate-200 p-4">
              <h3 class="font-semibold text-slate-900">24 小時用電設備</h3>
              <template v-if="electricity.needs24Hour === true">
                <p class="mt-3 text-sm text-slate-600">
                  獨立斷路器：{{ displayChoice(electricity.has24HourBreaker, '已確認', '未確認') }}
                </p>
                <p class="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{{ displayValue(electricity.equipment24Hour) }}</p>
              </template>
              <p v-else class="mt-3 text-sm text-slate-500">{{ missingText }}</p>
            </div>
            <div class="rounded-xl border border-slate-200 p-4">
              <h3 class="font-semibold text-slate-900">戶外用電設備</h3>
              <template v-if="electricity.needsOutdoorPower === true">
                <p class="mt-3 text-sm text-slate-600">
                  斷路器及漏電斷路器：{{ displayChoice(electricity.hasOutdoorBreakerAndRCD, '已確認', '未確認') }}
                </p>
                <p class="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{{ displayValue(electricity.outdoorEquipment) }}</p>
              </template>
              <p v-else class="mt-3 text-sm text-slate-500">{{ missingText }}</p>
            </div>
          </div>

          <div class="rounded-xl border border-slate-200">
            <div class="flex flex-col gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 class="font-semibold text-slate-900">自備器材規格清單</h3>
                <p class="mt-0.5 text-xs text-slate-500">活動單位填寫的設備名稱、數量與電力規格</p>
              </div>
              <p v-if="smallEquipment.length" class="text-sm font-semibold text-teal-700">
                總安培數 {{ formatAmps(smallEquipmentTotalAmps) }} A
              </p>
            </div>
            <div v-if="smallEquipment.length" class="overflow-x-auto">
              <table class="min-w-[760px] w-full text-left text-sm">
                <thead class="text-xs text-slate-500">
                  <tr>
                    <th class="px-4 py-3 font-semibold">設備名稱</th>
                    <th class="px-4 py-3 font-semibold">數量</th>
                    <th class="px-4 py-3 font-semibold">瓦數</th>
                    <th class="px-4 py-3 font-semibold">電壓</th>
                    <th class="px-4 py-3 font-semibold">安培數</th>
                    <th class="px-4 py-3 font-semibold">備註</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  <tr v-for="(equipment, index) in smallEquipment" :key="`${equipment.name || 'equipment'}-${index}`">
                    <td class="px-4 py-3 font-semibold text-slate-900">{{ displayValue(equipment.name) }}</td>
                    <td class="px-4 py-3 text-slate-600">{{ displayValue(equipment.quantity) }}</td>
                    <td class="px-4 py-3 text-slate-600">{{ displayEquipmentPower(equipment, 'wattage') }}</td>
                    <td class="px-4 py-3 text-slate-600">{{ displayEquipmentPower(equipment, 'voltage') }}</td>
                    <td class="px-4 py-3 font-semibold text-teal-700">{{ displayEquipmentAmps(equipment) }}</td>
                    <td class="px-4 py-3 text-slate-600">{{ displayValue(equipment.notes) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="px-4 py-8 text-center text-sm text-slate-500">
              {{ missingText }}
            </p>
          </div>
        </div>
      </section>

      <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div class="mb-6">
          <h2 class="text-lg font-bold text-slate-900">接拆電簽名檔</h2>
          <p class="mt-1 text-sm text-slate-500">共六個簽名：接電與拆電各有兩位檢核人，申請單位及管理單位簽名由兩個階段共用。</p>
        </div>

        <div class="mb-6 grid gap-2 rounded-xl bg-slate-100 p-1.5 sm:grid-cols-3">
          <button
            type="button"
            :disabled="submitting"
            class="flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors"
            :class="activeTab === 'connect' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
            @click="activeTab = 'connect'"
          >
            <LucideCircleCheck v-if="connectSignaturesComplete" class="h-4 w-4 text-emerald-600" />
            <LucideZap v-else class="h-4 w-4" />
            接電簽名
          </button>
          <button
            type="button"
            :disabled="submitting"
            class="flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors"
            :class="activeTab === 'disconnect' ? 'bg-white text-orange-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
            @click="activeTab = 'disconnect'"
          >
            <LucideCircleCheck v-if="disconnectSignaturesComplete" class="h-4 w-4 text-emerald-600" />
            <LucideZapOff v-else class="h-4 w-4" />
            拆電簽名
          </button>
          <button
            type="button"
            :disabled="submitting"
            class="flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors"
            :class="activeTab === 'shared' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
            @click="activeTab = 'shared'"
          >
            <LucideCircleCheck v-if="sharedSignaturesComplete" class="h-4 w-4 text-emerald-600" />
            <LucideUsers v-else class="h-4 w-4" />
            申請單位及管理單位
          </button>
        </div>

        <div v-if="activeTab === 'connect'" class="rounded-xl border border-teal-200 bg-teal-50/40 p-4 sm:p-5">
            <div class="mb-5 flex items-center gap-3">
              <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-100">
                <LucideZap class="h-4 w-4 text-teal-700" />
              </span>
              <div>
                <h3 class="font-bold text-slate-900">接電簽名檔</h3>
                <p class="mt-0.5 text-xs text-slate-500">請完成兩位接電檢核人簽名。</p>
              </div>
            </div>
            <div class="grid gap-6 lg:grid-cols-2">
              <SignaturePad v-model="electricianSignature" label="申請單位的接電檢核人" fluid />
              <SignaturePad v-model="facilitySignature" label="園區設備承商接電檢核人" fluid />
            </div>
        </div>

        <div v-else-if="activeTab === 'disconnect'" class="rounded-xl border border-orange-200 bg-orange-50/40 p-4 sm:p-5">
            <div class="mb-5 flex items-center gap-3">
              <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-100">
                <LucideZapOff class="h-4 w-4 text-orange-700" />
              </span>
              <div>
                <h3 class="font-bold text-slate-900">拆電簽名檔</h3>
                <p class="mt-0.5 text-xs text-slate-500">請完成兩位拆電檢核人簽名。</p>
              </div>
            </div>
            <div class="grid gap-6 lg:grid-cols-2">
              <SignaturePad v-model="disconnectElectricianSignature" label="申請單位的拆電檢核人" fluid />
              <SignaturePad v-model="disconnectFacilitySignature" label="園區設備承商拆電檢核人" fluid />
            </div>
        </div>

        <div v-else class="rounded-xl border border-sky-200 bg-sky-50/40 p-4 sm:p-5">
            <div class="mb-5 flex items-center gap-3">
              <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-100">
                <LucideUsers class="h-4 w-4 text-sky-700" />
              </span>
              <div>
                <h3 class="font-bold text-slate-900">申請單位及管理單位簽名檔</h3>
                <p class="mt-0.5 text-xs text-slate-500">這兩個簽名由接電與拆電紀錄共用。</p>
              </div>
            </div>
            <div class="grid gap-6 lg:grid-cols-2">
              <SignaturePad v-model="applicantSignature" label="申請單位" fluid />
              <SignaturePad v-model="managementSignature" label="管理單位" fluid />
            </div>
        </div>

        <div class="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div>
            <p class="text-sm font-semibold text-slate-800">簽名進度：{{ completedSignatureCount }} / 6</p>
            <p class="mt-1 text-xs" :class="allSignaturesComplete ? 'text-emerald-700' : 'text-slate-500'">
              {{ allSignaturesComplete ? '六個簽名均已完成，可以儲存。' : '需完成全部六個簽名後方可儲存。' }}
            </p>
          </div>
          <button
            type="button"
            :disabled="!allSignaturesComplete || submitting"
            class="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 sm:mt-0 sm:w-auto"
            @click="handleSave"
          >
            <LucideLoader2 v-if="submitting" class="h-4 w-4 animate-spin" />
            <LucideSave v-else class="h-4 w-4" />
            {{ submitting ? '儲存中' : '儲存全部簽名' }}
          </button>
        </div>
      </section>
    </template>
  </div>
</template>
