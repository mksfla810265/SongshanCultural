<script setup lang="ts">
import { getVenueById, normalizeVenueId } from '~~/shared/constants/venues'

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
  period?: string | null
  periodLabel?: string | null
  startDate?: string | null
  endDate?: string | null
  estimatedPowerAmps?: number | null
  maxBreakerSpec?: string | null
  phaseR?: number | null
  phaseS?: number | null
  phaseT?: number | null
}

interface ApplicantSmallEquipment {
  name?: string | null
  quantity?: number | null
  powerSpec?: string | null
  dimensions?: string | null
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
  purposes?: {
    stageLighting?: boolean | null
    exhibitionLighting?: boolean | null
    exhibitPower?: boolean | null
    hairStyling?: boolean | null
    videoStreaming?: boolean | null
    catering?: boolean | null
    other?: string | null
  } | null
  smallEquipmentOnly?: boolean | null
  smallEquipmentList?: ApplicantSmallEquipment[] | null
  cableFixedToWall?: boolean | null
}

interface PowerEstimateGroup {
  venueId: string
  venueName: string
  estimates: ApplicantPowerEstimate[]
}

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)
const applicantDataMissingText = '活動單位未填妥'

const { data: activity, status: activityStatus, error: activityError } = useFetch<ActivityDetail>(
  computed(() => `/api/admin/venue-ops/activities/${activityId.value}`),
)
const {
  data: electricity,
  status: electricityStatus,
  error: electricityError,
} = useFetch<ApplicantElectricity | null>(
  computed(() => `/api/applications/${activityId.value}/electricity`),
)

const purposeDefinitions = [
  { key: 'stageLighting', label: '舞台燈光' },
  { key: 'exhibitionLighting', label: '展場照明' },
  { key: 'exhibitPower', label: '展品用電' },
  { key: 'hairStyling', label: '梳化造型設備' },
  { key: 'videoStreaming', label: '影音直播' },
  { key: 'catering', label: '餐飲設備' },
] as const

function hasValue(value: unknown) {
  return value !== undefined
    && value !== null
    && (typeof value !== 'string' || value.trim() !== '')
}

function displayValue(value: unknown, suffix = '') {
  if (!hasValue(value)) return applicantDataMissingText
  return `${String(value).trim()}${suffix}`
}

function displayDateRange(start?: string | null, end?: string | null) {
  if (!hasValue(start) && !hasValue(end)) return applicantDataMissingText
  if (start && end && start !== end) return `${start} ～ ${end}`
  return start || end || applicantDataMissingText
}

function estimateKey(estimate: ApplicantPowerEstimate, index: number) {
  return estimate.key || `${estimate.venueId || 'venue'}-${estimate.period || 'period'}-${index}`
}

function attachmentDownloadUrl(fileId: string) {
  return `/api/files/${encodeURIComponent(fileId)}/download`
}

const powerEstimates = computed(() =>
  Array.isArray(electricity.value?.powerEstimates)
    ? electricity.value.powerEstimates
    : [],
)

const smallEquipment = computed(() =>
  Array.isArray(electricity.value?.smallEquipmentList)
    ? electricity.value.smallEquipmentList
    : [],
)

const requestedVenueIds = computed(() =>
  [...new Set(
    (activity.value?.venueIds ?? [])
      .map(venueId => normalizeVenueId(venueId))
      .filter(Boolean),
  )],
)

const activityVenueText = computed(() => {
  const names = requestedVenueIds.value.map(venueId => getVenueById(venueId)?.name || venueId)
  return names.length ? names.join('、') : activity.value?.venueName || ''
})

const selectedPurposes = computed(() => {
  const purposes = electricity.value?.purposes
  if (!purposes) return []

  const labels: string[] = purposeDefinitions
    .filter(item => purposes[item.key] === true)
    .map(item => item.label)
  const other = purposes.other?.trim()
  if (other) labels.push(`其他：${other}`)

  return labels
})

const hasApplicantElectricityData = computed(() => {
  const data = electricity.value
  if (!data) return false

  return data.needsElectricity === true
    || data.needs24Hour === true
    || data.has24HourBreaker === true
    || data.needsOutdoorPower === true
    || data.hasOutdoorBreakerAndRCD === true
    || data.smallEquipmentOnly === true
    || data.cableFixedToWall === true
    || powerEstimates.value.length > 0
    || smallEquipment.value.length > 0
    || selectedPurposes.value.length > 0
    || [
      data.electricianName,
      data.electricianPhone,
      data.electricianLicenseFileId,
      data.estimatedPowerAmps,
      data.maxBreakerSpec,
      data.phaseR,
      data.phaseS,
      data.phaseT,
      data.equipment24Hour,
      data.outdoorEquipment,
    ].some(hasValue)
})

const powerEstimateGroups = computed<PowerEstimateGroup[]>(() => {
  const groups = new Map<string, PowerEstimateGroup>()

  requestedVenueIds.value.forEach((venueId) => {
    groups.set(venueId, {
      venueId,
      venueName: getVenueById(venueId)?.name || venueId,
      estimates: [],
    })
  })

  powerEstimates.value.forEach((estimate) => {
    const venueId = normalizeVenueId(estimate.venueId?.trim() || 'unknown')
    const venueName = estimate.venueName?.trim() || estimate.venueId?.trim() || applicantDataMissingText
    const existing = groups.get(venueId)

    if (existing) {
      existing.estimates.push(estimate)
      return
    }

    groups.set(venueId, {
      venueId,
      venueName,
      estimates: [estimate],
    })
  })

  return [...groups.values()]
})

const hasLegacyPowerEstimate = computed(() => {
  const data = electricity.value
  if (!data) return false

  return [
    data.estimatedPowerAmps,
    data.maxBreakerSpec,
    data.phaseR,
    data.phaseS,
    data.phaseT,
  ].some(hasValue)
})

const electricianLicenseAttachment = computed(() => {
  const fileId = electricity.value?.electricianLicenseFileId
  if (!fileId) return null

  return activity.value?.attachments?.find(attachment =>
    attachment.id === fileId || attachment.fileId === fileId,
  ) ?? null
})

const isLoading = computed(() =>
  activityStatus.value === 'pending' || electricityStatus.value === 'pending',
)
const loadError = computed(() => activityError.value || electricityError.value)
</script>

<template>
  <div class="space-y-6">
    <header
      class="relative overflow-hidden rounded-2xl border border-teal-100 bg-gradient-to-br from-white via-teal-50/40 to-sky-50/70 px-5 py-6 shadow-sm sm:px-7 sm:py-7"
      :aria-busy="activityStatus === 'pending'"
    >
      <div class="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-teal-200/30 blur-2xl" />
      <div class="absolute -bottom-24 left-1/3 h-52 w-52 rounded-full bg-sky-200/30 blur-3xl" />

      <div class="relative">
        <NuxtLink
          :to="`/admin/venue-ops/${activityId}`"
          class="mb-8 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-teal-700"
        >
          <LucideArrowLeft class="h-4 w-4" />
          返回活動詳情
        </NuxtLink>

        <div class="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div class="mb-3 inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white/80 px-3 py-1 text-xs font-semibold text-teal-700">
              <LucideZap class="h-3.5 w-3.5" />
              用電資料總覽
            </div>
            <h1 class="min-h-9 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              <span
                v-if="activityStatus === 'pending'"
                aria-hidden="true"
                class="block h-8 w-72 max-w-full rounded-lg bg-slate-200/80"
              />
              <span v-else>{{ activity?.activityName || '' }}</span>
            </h1>
            <p class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
              <span
                v-if="activityStatus === 'pending'"
                aria-hidden="true"
                class="h-4 w-36 rounded bg-slate-200/80"
              />
              <template v-else>
                <span>{{ activity?.organizationName || '' }}</span>
                <span v-if="activity?.organizationName" class="text-slate-600">•</span>
              </template>
              <span
                v-if="activityStatus === 'pending'"
                aria-hidden="true"
                class="h-4 w-24 rounded bg-slate-200/80"
              />
              <span v-else>活動編碼 #{{ activityId }}</span>
            </p>
          </div>

          <div class="flex w-full items-center gap-3 rounded-xl border border-teal-100 bg-white/80 px-4 py-3 shadow-sm backdrop-blur-sm sm:w-64">
            <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-100">
              <LucideBuilding2 class="h-5 w-5 text-teal-700" />
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-xs text-slate-400">使用場地</p>
              <div
                v-if="activityStatus === 'pending'"
                aria-hidden="true"
                class="mt-1 h-4 w-28 rounded bg-slate-200/80"
              />
              <p v-else class="mt-0.5 min-h-5 text-sm font-semibold text-slate-800">
                {{ activityVenueText }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>

    <section v-if="isLoading" class="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <div class="flex flex-col items-center justify-center py-12 text-center">
        <div class="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50">
          <LucideLoader2 class="h-6 w-6 animate-spin text-teal-700" />
        </div>
        <p class="mt-4 text-sm font-medium text-slate-700">正在載入活動單位用電資料</p>
      </div>
    </section>

    <section v-else-if="loadError" class="rounded-2xl border border-red-200 bg-red-50 p-6">
      <div class="flex items-start gap-3">
        <LucideCircleAlert class="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div>
          <h2 class="font-semibold text-red-900">資料載入失敗</h2>
          <p class="mt-1 text-sm text-red-700">目前無法取得活動單位用電資料，請稍後重新整理頁面。</p>
        </div>
      </div>
    </section>

    <section
      v-else-if="!electricity || !hasApplicantElectricityData"
      class="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm"
    >
      <div class="flex flex-col items-center px-6 py-16 text-center">
        <div class="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 ring-8 ring-amber-50/50">
          <LucideFileQuestion class="h-8 w-8 text-amber-600" />
        </div>
        <h2 class="mt-6 text-xl font-bold text-slate-900">{{ applicantDataMissingText }}</h2>
        <p class="mt-2 max-w-md text-sm leading-6 text-slate-500">
          此活動尚無可供場務確認的用電申請內容，待活動單位完成填寫後會顯示於此頁。
        </p>
      </div>
    </section>

    <template v-else>
      <section class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-slate-500">用電需求</span>
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50">
              <LucideZap class="h-4 w-4 text-teal-700" />
            </span>
          </div>
          <p class="mt-3 text-lg font-bold text-slate-900">
            {{ electricity.needsElectricity ? '需要用電' : '未提出需求' }}
          </p>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-slate-500">用電時段</span>
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50">
              <LucideCalendarClock class="h-4 w-4 text-sky-700" />
            </span>
          </div>
          <p class="mt-3 text-lg font-bold text-slate-900">{{ powerEstimates.length }} 筆</p>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-slate-500">24 小時用電</span>
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50">
              <LucideClock3 class="h-4 w-4 text-violet-700" />
            </span>
          </div>
          <p class="mt-3 text-lg font-bold text-slate-900">
            {{ electricity.needs24Hour ? '有需求' : '無需求' }}
          </p>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-slate-500">戶外用電</span>
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50">
              <LucideCloudSun class="h-4 w-4 text-amber-700" />
            </span>
          </div>
          <p class="mt-3 text-lg font-bold text-slate-900">
            {{ electricity.needsOutdoorPower ? '有需求' : '無需求' }}
          </p>
        </div>
      </section>

      <div class="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div class="space-y-6">
          <section class="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div class="flex items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50">
                <LucideUserRoundCog class="h-5 w-5 text-teal-700" />
              </span>
              <div>
                <h2 class="font-bold text-slate-900">電氣技師資料</h2>
                <p class="mt-0.5 text-xs text-slate-500">活動單位提供的專業人員與證明文件</p>
              </div>
            </div>

            <div class="grid gap-5 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
              <div>
                <p class="text-xs font-medium text-slate-400">技師姓名</p>
                <p class="mt-2 text-sm font-semibold text-slate-900">
                  {{ displayValue(electricity.electricianName) }}
                </p>
              </div>
              <div>
                <p class="text-xs font-medium text-slate-400">聯絡電話</p>
                <p class="mt-2 text-sm font-semibold text-slate-900">
                  {{ displayValue(electricity.electricianPhone) }}
                </p>
              </div>
              <div>
                <p class="text-xs font-medium text-slate-400">證明文件</p>
                <a
                  v-if="electricity.electricianLicenseFileId && !electricianLicenseAttachment?.missing"
                  :href="attachmentDownloadUrl(electricity.electricianLicenseFileId)"
                  class="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 transition-colors hover:text-teal-900"
                >
                  <LucideFileDown class="h-4 w-4" />
                  {{ electricianLicenseAttachment?.name || '下載證明文件' }}
                </a>
                <p v-else class="mt-2 text-sm font-semibold text-amber-700">
                  {{ applicantDataMissingText }}
                </p>
              </div>
            </div>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div class="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div class="flex items-center gap-3">
                <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50">
                  <LucideGauge class="h-5 w-5 text-sky-700" />
                </span>
                <div>
                  <h2 class="font-bold text-slate-900">場地用電預估</h2>
                  <p class="mt-0.5 text-xs text-slate-500">依場地與進場、活動、撤場時段整理</p>
                </div>
              </div>
              <span class="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                {{ powerEstimateGroups.length }} 個場地
              </span>
            </div>

            <div class="space-y-5 p-5 sm:p-6">
              <article
                v-for="group in powerEstimateGroups"
                :key="group.venueId"
                class="overflow-hidden rounded-xl border border-slate-200"
              >
                <div class="flex items-center gap-2 bg-slate-50 px-4 py-3">
                  <LucideMapPin class="h-4 w-4 text-teal-700" />
                  <h3 class="text-sm font-bold text-slate-900">{{ group.venueName }}</h3>
                </div>

                <div v-if="group.estimates.length" class="grid gap-px bg-slate-200 md:grid-cols-3">
                  <div
                    v-for="(estimate, index) in group.estimates"
                    :key="estimateKey(estimate, index)"
                    class="bg-white p-4"
                  >
                    <div class="flex items-start justify-between gap-3">
                      <div>
                        <p class="text-sm font-bold text-slate-900">
                          {{ displayValue(estimate.periodLabel || estimate.period) }}
                        </p>
                        <p class="mt-1 text-xs text-slate-500">
                          {{ displayDateRange(estimate.startDate, estimate.endDate) }}
                        </p>
                      </div>
                      <span class="rounded-lg bg-teal-50 px-2.5 py-1.5 text-sm font-bold text-teal-800">
                        {{ displayValue(estimate.estimatedPowerAmps, ' A') }}
                      </span>
                    </div>

                    <dl
                      v-if="hasValue(estimate.maxBreakerSpec) || hasValue(estimate.phaseR) || hasValue(estimate.phaseS) || hasValue(estimate.phaseT)"
                      class="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs"
                    >
                      <div v-if="hasValue(estimate.maxBreakerSpec)" class="flex justify-between gap-3">
                        <dt class="text-slate-400">斷路器規格</dt>
                        <dd class="font-medium text-slate-700">{{ estimate.maxBreakerSpec }}</dd>
                      </div>
                      <div v-if="hasValue(estimate.phaseR) || hasValue(estimate.phaseS) || hasValue(estimate.phaseT)" class="flex justify-between gap-3">
                        <dt class="text-slate-400">R / S / T 相</dt>
                        <dd class="font-medium text-slate-700">
                          {{ displayValue(estimate.phaseR) }} / {{ displayValue(estimate.phaseS) }} / {{ displayValue(estimate.phaseT) }}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
                <div v-else class="flex items-center gap-3 border-t border-amber-100 bg-amber-50 px-4 py-4">
                  <LucideTriangleAlert class="h-5 w-5 shrink-0 text-amber-600" />
                  <div>
                    <p class="text-sm font-semibold text-amber-900">{{ applicantDataMissingText }}</p>
                    <p class="mt-0.5 text-xs text-amber-700">此場地尚未填寫各時段預估用電量。</p>
                  </div>
                </div>
              </article>

              <div
                v-if="!powerEstimateGroups.length"
                class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-5 text-center"
              >
                <LucideTriangleAlert class="mx-auto h-5 w-5 text-amber-600" />
                <p class="mt-2 text-sm font-semibold text-amber-800">{{ applicantDataMissingText }}</p>
              </div>

              <div v-if="hasLegacyPowerEstimate" class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p class="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">整體預估資料</p>
                <dl class="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <dt class="text-xs text-slate-400">預估用電量</dt>
                    <dd class="mt-1 font-semibold text-slate-800">{{ displayValue(electricity.estimatedPowerAmps, ' A') }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-400">斷路器規格</dt>
                    <dd class="mt-1 font-semibold text-slate-800">{{ displayValue(electricity.maxBreakerSpec) }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-400">R 相</dt>
                    <dd class="mt-1 font-semibold text-slate-800">{{ displayValue(electricity.phaseR, ' A') }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-400">S 相</dt>
                    <dd class="mt-1 font-semibold text-slate-800">{{ displayValue(electricity.phaseS, ' A') }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-400">T 相</dt>
                    <dd class="mt-1 font-semibold text-slate-800">{{ displayValue(electricity.phaseT, ' A') }}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>

          <section class="grid gap-4 lg:grid-cols-2">
            <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div class="flex items-start justify-between gap-4">
                <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50">
                  <LucideClock3 class="h-5 w-5 text-violet-700" />
                </span>
                <span
                  class="rounded-full px-2.5 py-1 text-xs font-semibold"
                  :class="electricity.needs24Hour ? 'bg-violet-50 text-violet-700' : 'bg-slate-100 text-slate-500'"
                >
                  {{ electricity.needs24Hour ? '有需求' : '無需求' }}
                </span>
              </div>
              <h2 class="mt-4 font-bold text-slate-900">24 小時用電</h2>
              <template v-if="electricity.needs24Hour">
                <div class="mt-4 space-y-3">
                  <div class="flex items-center gap-2 text-sm">
                    <LucideCircleCheck v-if="electricity.has24HourBreaker" class="h-4 w-4 text-emerald-600" />
                    <LucideCircleX v-else class="h-4 w-4 text-amber-600" />
                    <span class="text-slate-700">
                      {{ electricity.has24HourBreaker ? '已確認設有獨立斷路器' : '獨立斷路器尚未確認' }}
                    </span>
                  </div>
                  <div class="rounded-lg bg-slate-50 p-3">
                    <p class="text-xs text-slate-400">設備說明</p>
                    <p class="mt-1 whitespace-pre-line text-sm leading-6 text-slate-700">
                      {{ displayValue(electricity.equipment24Hour) }}
                    </p>
                  </div>
                </div>
              </template>
              <p v-else class="mt-3 text-sm text-slate-500">本次活動未申請 24 小時不斷電。</p>
            </div>

            <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div class="flex items-start justify-between gap-4">
                <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50">
                  <LucideCloudSun class="h-5 w-5 text-amber-700" />
                </span>
                <span
                  class="rounded-full px-2.5 py-1 text-xs font-semibold"
                  :class="electricity.needsOutdoorPower ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500'"
                >
                  {{ electricity.needsOutdoorPower ? '有需求' : '無需求' }}
                </span>
              </div>
              <h2 class="mt-4 font-bold text-slate-900">戶外用電</h2>
              <template v-if="electricity.needsOutdoorPower">
                <div class="mt-4 space-y-3">
                  <div class="flex items-center gap-2 text-sm">
                    <LucideCircleCheck v-if="electricity.hasOutdoorBreakerAndRCD" class="h-4 w-4 text-emerald-600" />
                    <LucideCircleX v-else class="h-4 w-4 text-amber-600" />
                    <span class="text-slate-700">
                      {{ electricity.hasOutdoorBreakerAndRCD ? '已確認斷路器與漏電斷路器' : '安全斷路器尚未確認' }}
                    </span>
                  </div>
                  <div class="rounded-lg bg-slate-50 p-3">
                    <p class="text-xs text-slate-400">設備與防護方式</p>
                    <p class="mt-1 whitespace-pre-line text-sm leading-6 text-slate-700">
                      {{ displayValue(electricity.outdoorEquipment) }}
                    </p>
                  </div>
                </div>
              </template>
              <p v-else class="mt-3 text-sm text-slate-500">本次活動未申請戶外用電。</p>
            </div>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div class="flex items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50">
                <LucidePlugZap class="h-5 w-5 text-orange-700" />
              </span>
              <div>
                <h2 class="font-bold text-slate-900">少量電氣設備</h2>
                <p class="mt-0.5 text-xs text-slate-500">活動單位自備的用電設備清單</p>
              </div>
            </div>

            <div class="p-5 sm:p-6">
              <div v-if="smallEquipment.length" class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="min-w-[720px] w-full text-left text-sm">
                  <thead class="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      <th class="px-4 py-3 font-semibold">設備名稱</th>
                      <th class="px-4 py-3 font-semibold">數量</th>
                      <th class="px-4 py-3 font-semibold">電力規格</th>
                      <th class="px-4 py-3 font-semibold">尺寸</th>
                      <th class="px-4 py-3 font-semibold">備註</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    <tr v-for="(equipment, index) in smallEquipment" :key="`${equipment.name || 'equipment'}-${index}`">
                      <td class="px-4 py-3 font-semibold text-slate-900">{{ displayValue(equipment.name) }}</td>
                      <td class="px-4 py-3 text-slate-600">{{ displayValue(equipment.quantity) }}</td>
                      <td class="px-4 py-3 text-slate-600">{{ displayValue(equipment.powerSpec) }}</td>
                      <td class="px-4 py-3 text-slate-600">{{ displayValue(equipment.dimensions) }}</td>
                      <td class="px-4 py-3 text-slate-600">{{ displayValue(equipment.notes) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-else class="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-4">
                <LucidePackageOpen class="h-5 w-5 text-slate-400" />
                <p class="text-sm font-medium text-slate-600">
                  {{ electricity.smallEquipmentOnly === false ? '本次未申請少量電氣設備' : applicantDataMissingText }}
                </p>
              </div>
            </div>
          </section>
        </div>

        <aside class="space-y-5 xl:sticky xl:top-6">
          <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div class="flex items-center gap-2">
              <LucideListChecks class="h-5 w-5 text-teal-700" />
              <h2 class="font-bold text-slate-900">用電用途</h2>
            </div>
            <div v-if="selectedPurposes.length" class="mt-4 flex flex-wrap gap-2">
              <span
                v-for="purpose in selectedPurposes"
                :key="purpose"
                class="rounded-lg border border-teal-100 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800"
              >
                {{ purpose }}
              </span>
            </div>
            <p v-else class="mt-4 rounded-lg bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-800">
              {{ applicantDataMissingText }}
            </p>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div class="flex items-center gap-2">
              <LucideShieldCheck class="h-5 w-5 text-teal-700" />
              <h2 class="font-bold text-slate-900">線路安全確認</h2>
            </div>

            <div
              class="mt-4 rounded-xl border p-4"
              :class="electricity.cableFixedToWall ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'"
            >
              <div class="flex items-start gap-3">
                <LucideBadgeCheck v-if="electricity.cableFixedToWall" class="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <LucideTriangleAlert v-else class="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <p
                    class="text-sm font-bold"
                    :class="electricity.cableFixedToWall ? 'text-emerald-900' : 'text-amber-900'"
                  >
                    {{ electricity.cableFixedToWall ? '活動單位已確認' : '尚未完成確認' }}
                  </p>
                  <p
                    class="mt-1 text-xs leading-5"
                    :class="electricity.cableFixedToWall ? 'text-emerald-700' : 'text-amber-700'"
                  >
                    用電線路與設備將依園區規則固定配置，避免跨越動線及造成通行風險。
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section class="rounded-2xl border border-teal-100 bg-teal-50/70 p-5 shadow-sm">
            <div class="flex items-center gap-2 text-teal-700">
              <LucideInfo class="h-4 w-4" />
              <p class="text-xs font-semibold uppercase tracking-wide">資料來源</p>
            </div>
            <p class="mt-3 text-sm leading-6 text-slate-600">
              本頁內容來自活動單位提交的用電需求表，僅供場務於接拆電作業前確認。
            </p>
          </section>
        </aside>
      </div>
    </template>
  </div>
</template>
