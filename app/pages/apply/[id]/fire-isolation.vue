<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import DateTimePeriodPicker from '~/components/form/DateTimePeriodPicker.vue'
import { getVenueById, normalizeVenueId } from '~~/shared/constants/venues'
import { fireIsolationSchema, type FireIsolationForm } from '~~/shared/schemas'
import { calculateFireIsolationCompletionPercent } from '~~/shared/utils/fire-isolation-progress'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()

const { data: existing } = await useFetch(`/api/applications/${applicationId}/fire-isolation`)
const { data: basicInfo } = await useFetch(`/api/applications/${applicationId}/basic-info`)

const validationSchema = toTypedSchema(fireIsolationSchema)
const fireIsolationAllowedHours = Array.from({ length: 17 }, (_, index) => index + 7)
const fireIsolationAllowedMinutesByHour = {
  23: [0],
}

function normalizeString(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function normalizeDateTimeLocal(value: unknown) {
  const stringValue = normalizeString(value).trim()
  if (!stringValue) return ''

  const directMatch = stringValue.replace(' ', 'T').match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/)
  if (directMatch) return directMatch[1]

  const date = new Date(stringValue)
  if (Number.isNaN(date.getTime())) return stringValue

  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return localDate.toISOString().slice(0, 16)
}

function normalizeYesNo(value: unknown): 'yes' | 'no' | '' {
  return value === 'yes' || value === 'no' ? value : ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const existingFireIsolation = existing.value && typeof existing.value === 'object'
  ? existing.value as Partial<FireIsolationForm>
  : null
const existingSiteManager = existingFireIsolation?.siteManager
const existingReasons = existingFireIsolation?.reasons

const selectedVenues = computed(() => {
  const info = basicInfo.value as { venueIds?: unknown } | null
  if (!Array.isArray(info?.venueIds)) return []

  return info.venueIds
    .filter((venueId): venueId is string => typeof venueId === 'string' && venueId.trim().length > 0)
    .map((venueId) => {
      const normalizedVenueId = normalizeVenueId(venueId)
      return {
        venueId: normalizedVenueId,
        venueName: getVenueById(normalizedVenueId)?.name ?? normalizedVenueId,
      }
    })
    .filter((venue, index, venues) => venues.findIndex(item => item.venueId === venue.venueId) === index)
})

function normalizePeriods(value: unknown) {
  if (!Array.isArray(value)) return []

  return value
    .filter(isRecord)
    .map(period => ({
      startTime: normalizeDateTimeLocal(period.startTime),
      endTime: normalizeDateTimeLocal(period.endTime),
    }))
}

function initialIsolationSchedules(): FireIsolationForm['isolationSchedules'] {
  const rawSchedules = Array.isArray(existingFireIsolation?.isolationSchedules)
    ? existingFireIsolation.isolationSchedules
    : []
  const storedSchedules = new Map(rawSchedules
    .filter(isRecord)
    .map((schedule) => {
      const venueId = normalizeVenueId(normalizeString(schedule.venueId))
      return [venueId, normalizePeriods(schedule.periods)] as const
    })
    .filter(([venueId]) => venueId))
  const legacyPeriod = {
    startTime: normalizeDateTimeLocal(existingFireIsolation?.isolationStartTime),
    endTime: normalizeDateTimeLocal(existingFireIsolation?.isolationEndTime),
  }

  return selectedVenues.value.map((venue, venueIndex) => {
    const storedPeriods = storedSchedules.get(venue.venueId) ?? []
    const periods = storedPeriods.length > 0
      ? storedPeriods
      : venueIndex === 0 && (legacyPeriod.startTime || legacyPeriod.endTime)
        ? [legacyPeriod]
        : [{ startTime: '', endTime: '' }]

    return { ...venue, periods }
  })
}

const initialValues: FireIsolationForm = {
  needsFireIsolation: typeof existingFireIsolation?.needsFireIsolation === 'boolean'
    ? existingFireIsolation.needsFireIsolation
    : null,
  activityName: normalizeString(existingFireIsolation?.activityName),
  activityLocation: normalizeString(existingFireIsolation?.activityLocation),
  siteManager: {
    name: normalizeString(existingSiteManager?.name),
    phone: normalizeString(existingSiteManager?.phone),
  },
  isolationSchedules: initialIsolationSchedules(),
  reasons: {
    dustAndConstruction: existingReasons?.dustAndConstruction === true,
    smokeAndFlash: existingReasons?.smokeAndFlash === true,
    other: normalizeString(existingReasons?.other),
  },
  hasWoodwork: normalizeYesNo(existingFireIsolation?.hasWoodwork),
  woodworkFloorProtection: existingFireIsolation?.woodworkFloorProtection === true,
  hasSmokeEffects: normalizeYesNo(existingFireIsolation?.hasSmokeEffects),
  smokeEffectFireExtinguisher: existingFireIsolation?.smokeEffectFireExtinguisher === true,
  safetyResponsibility: existingFireIsolation?.safetyResponsibility === true,
}

const { errors, handleSubmit, setFieldValue, submitCount, values } = useForm<FireIsolationForm>({
  validationSchema,
  initialValues,
})

const basicInfoActivityName = computed(() => {
  const info = basicInfo.value as { activityName?: unknown } | null
  return normalizeString(info?.activityName)
})

const basicInfoActivityLocation = computed(() => {
  return selectedVenues.value
    .map(venue => venue.venueName)
    .join('、')
})

const isolationMinDate = computed(() => {
  const info = basicInfo.value as { moveInStartDate?: unknown } | null
  return normalizeString(info?.moveInStartDate).slice(0, 10)
})

const isolationMaxDate = computed(() => {
  const info = basicInfo.value as { moveOutEndDate?: unknown } | null
  return normalizeString(info?.moveOutEndDate).slice(0, 10)
})

function reconcileIsolationSchedules() {
  const existingSchedules = Array.isArray(values.isolationSchedules) ? values.isolationSchedules : []
  const scheduleLookup = new Map(existingSchedules.map(schedule => [normalizeVenueId(schedule.venueId), schedule]))
  const nextSchedules = selectedVenues.value.map((venue) => {
    const current = scheduleLookup.get(venue.venueId)
    return {
      ...venue,
      periods: current?.periods?.length
        ? current.periods
        : [{ startTime: '', endTime: '' }],
    }
  })

  if (JSON.stringify(nextSchedules) !== JSON.stringify(existingSchedules)) {
    setFieldValue('isolationSchedules', nextSchedules)
  }
}

// Auto-fill from basic info
watchEffect(() => {
  if (values.needsFireIsolation !== true) return

  setFieldValue('activityName', basicInfoActivityName.value)
  setFieldValue('activityLocation', basicInfoActivityLocation.value)
  reconcileIsolationSchedules()
})

// Fields
const needsFireIsolation = useField<boolean | null>('needsFireIsolation')
const siteManagerName = useField<string>('siteManager.name')
const siteManagerPhone = useField<string>('siteManager.phone')
const reasonDust = useField<boolean>('reasons.dustAndConstruction')
const reasonSmoke = useField<boolean>('reasons.smokeAndFlash')
const reasonOther = useField<string>('reasons.other')
const hasWoodwork = useField<string>('hasWoodwork')
const woodworkFloorProtection = useField<boolean>('woodworkFloorProtection')
const hasSmokeEffects = useField<string>('hasSmokeEffects')
const smokeEffectFireExtinguisher = useField<boolean>('smokeEffectFireExtinguisher')
const safetyResponsibility = useField<boolean>('safetyResponsibility')
const incompletePeriodPrompts = ref<Set<string>>(new Set())

function periodPromptKey(scheduleIndex: number, periodIndex: number) {
  return `${scheduleIndex}-${periodIndex}`
}

function isPeriodFilled(period: { startTime: string, endTime: string }) {
  return Boolean(period.startTime && period.endTime && period.endTime > period.startTime)
}

function hasIncompletePeriodPrompt(scheduleIndex: number, periodIndex: number) {
  return incompletePeriodPrompts.value.has(periodPromptKey(scheduleIndex, periodIndex))
}

function setIncompletePeriodPrompt(scheduleIndex: number, periodIndex: number, visible: boolean) {
  const prompts = new Set(incompletePeriodPrompts.value)
  const key = periodPromptKey(scheduleIndex, periodIndex)
  if (visible) prompts.add(key)
  else prompts.delete(key)
  incompletePeriodPrompts.value = prompts
}

function updateIsolationPeriod(
  scheduleIndex: number,
  periodIndex: number,
  value: { start: string, end: string },
) {
  const updatedPeriod = { startTime: value.start, endTime: value.end }
  const schedules = values.isolationSchedules.map((schedule, currentScheduleIndex) => ({
    ...schedule,
    periods: currentScheduleIndex === scheduleIndex
      ? schedule.periods.map((period, currentPeriodIndex) => currentPeriodIndex === periodIndex
          ? updatedPeriod
          : period)
      : schedule.periods,
  }))
  setFieldValue('isolationSchedules', schedules)
  if (isPeriodFilled(updatedPeriod)) {
    setIncompletePeriodPrompt(scheduleIndex, periodIndex, false)
  }
}

function addIsolationPeriod(scheduleIndex: number) {
  const schedule = values.isolationSchedules[scheduleIndex]
  const previousPeriodIndex = (schedule?.periods.length ?? 0) - 1
  const previousPeriod = schedule?.periods[previousPeriodIndex]
  if (!previousPeriod || !isPeriodFilled(previousPeriod)) {
    if (previousPeriodIndex >= 0) {
      setIncompletePeriodPrompt(scheduleIndex, previousPeriodIndex, true)
    }
    notificationStore.add(
      'warning',
      '無法新增隔離時段',
      '請先完整填寫目前時段的開始與結束時間，再新增下一段。',
      4000,
    )
    return
  }

  const schedules = values.isolationSchedules.map((schedule, currentIndex) => currentIndex === scheduleIndex
    ? { ...schedule, periods: [...schedule.periods, { startTime: '', endTime: '' }] }
    : schedule)
  setFieldValue('isolationSchedules', schedules)
}

function removeIsolationPeriod(scheduleIndex: number, periodIndex: number) {
  const schedules = values.isolationSchedules.map((schedule, currentIndex) => currentIndex === scheduleIndex
    ? { ...schedule, periods: schedule.periods.filter((_, index) => index !== periodIndex) }
    : schedule)
  setFieldValue('isolationSchedules', schedules)
  incompletePeriodPrompts.value = new Set()
}

function unavailableIsolationPeriods(scheduleIndex: number, periodIndex: number) {
  const schedule = values.isolationSchedules[scheduleIndex]
  if (!schedule) return []

  return schedule.periods
    .filter((_, index) => index !== periodIndex)
    .filter(period => period.startTime && period.endTime)
    .map(period => ({ start: period.startTime, end: period.endTime }))
}

function periodError(scheduleIndex: number, periodIndex: number) {
  const startKey = `isolationSchedules[${scheduleIndex}].periods[${periodIndex}].startTime`
  const endKey = `isolationSchedules[${scheduleIndex}].periods[${periodIndex}].endTime`
  const errorBag = errors.value as Record<string, string | undefined>
  return errorBag[startKey]
    ?? errorBag[endKey]
    ?? errorBag[startKey.replaceAll('[', '.').replaceAll(']', '')]
    ?? errorBag[endKey.replaceAll('[', '.').replaceAll(']', '')]
    ?? ''
}

function shouldShowPeriodValidation(scheduleIndex: number, periodIndex: number) {
  return submitCount.value > 0 || hasIncompletePeriodPrompt(scheduleIndex, periodIndex)
}

const fireIsolationProgressData = computed(() => ({
  needsFireIsolation: values.needsFireIsolation,
  siteManager: {
    name: values.siteManager?.name,
    phone: values.siteManager?.phone,
  },
  isolationSchedules: values.isolationSchedules,
  hasWoodwork: values.hasWoodwork,
  woodworkFloorProtection: values.woodworkFloorProtection,
  hasSmokeEffects: values.hasSmokeEffects,
  smokeEffectFireExtinguisher: values.smokeEffectFireExtinguisher,
  safetyResponsibility: values.safetyResponsibility,
}))

const liveStepperProgress = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${applicationId}`,
  () => ({}),
)

watch(
  fireIsolationProgressData,
  (fireIsolationData) => {
    liveStepperProgress.value = {
      ...liveStepperProgress.value,
      'fire-isolation': fireIsolationData,
    }
  },
  { deep: true, immediate: true },
)

// Auto-save
async function saveFn(data: FireIsolationForm, validateStep = false) {
  const { isolationStartTime: _legacyStart, isolationEndTime: _legacyEnd, ...payload } = data
  await $fetch(`/api/applications/${applicationId}/fire-isolation${validateStep ? '?validate=1' : ''}`, {
    method: 'PUT',
    body: payload,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as FireIsolationForm),
  saveFn,
})

const completionPercent = computed(() =>
  calculateFireIsolationCompletionPercent(fireIsolationProgressData.value),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues, true)
  navigateTo(`/apply/${applicationId}/vehicle`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="flex items-center gap-3 text-2xl font-bold text-gray-900">
          消防隔離申請
          <span
            class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="completionPercent >= 100 ? 'bg-success/10 text-success' : 'bg-secondary-100 text-secondary-700'"
          >
            {{ completionPercent }}%
          </span>
        </h1>
        <p class="mt-1 text-sm text-gray-500">施工或特效需求之消防隔離申請</p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="isSaving" class="text-xs text-gray-400">儲存中...</span>
        <span v-else-if="lastSavedAt" class="text-xs text-gray-400">已自動儲存</span>
        <button
          type="button"
          class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          :disabled="isSaving"
          @click="saveNow"
        >
          儲存
        </button>
      </div>
    </div>

    <form @submit.prevent="onSubmit" class="space-y-6">
      <!-- 是否需要消防隔離 -->
      <FormSection title="消防隔離需求" access-key="fire-isolation.demand">
        <FormField label="是否需要消防隔離" name="needsFireIsolation" required>
          <div class="flex items-center gap-6">
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="needsFireIsolation.value.value"
                type="radio"
                :value="true"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">是</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="needsFireIsolation.value.value"
                type="radio"
                :value="false"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">否</span>
            </label>
          </div>
        </FormField>
      </FormSection>

      <ConditionalField :visible="needsFireIsolation.value.value === true">
        <!-- 基本消防隔離資訊 -->
        <FormSection title="基本消防隔離資訊">
          <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div class="rounded-lg bg-gray-50 p-4">
              <dt class="text-xs font-medium text-gray-500">活動名稱</dt>
              <dd class="mt-1 text-sm font-semibold text-gray-900">
                {{ basicInfoActivityName }}
              </dd>
            </div>

            <div class="rounded-lg bg-gray-50 p-4">
              <dt class="text-xs font-medium text-gray-500">活動地點</dt>
              <dd class="mt-1 text-sm font-semibold text-gray-900">
                {{ basicInfoActivityLocation }}
              </dd>
            </div>
          </dl>
        </FormSection>

        <!-- 現場管理人 -->
        <FormSection title="現場管理人" access-key="fire-isolation.site-manager" class="mt-6">
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField label="姓名" name="siteManager.name" required>
              <input
                v-model="siteManagerName.value.value"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入姓名"
              />
            </FormField>

            <FormField label="手機號碼" name="siteManager.phone" required>
              <input
                v-model="siteManagerPhone.value.value"
                type="tel"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入手機號碼"
              />
            </FormField>
          </div>
        </FormSection>

        <!-- 隔離時間 -->
        <FormSection title="隔離時間" access-key="fire-isolation.period" class="mt-6">
          <div
            v-if="values.isolationSchedules.length === 0"
            class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            此申請案尚未選擇租用場地，請先回到「基本資料」選擇場地。
          </div>

          <div v-else class="space-y-5">
            <article
              v-for="(schedule, scheduleIndex) in values.isolationSchedules"
              :key="schedule.venueId"
              class="overflow-hidden rounded-xl border border-gray-200 bg-white"
            >
              <header class="flex items-center gap-3 border-b border-gray-100 bg-gray-50 px-4 py-3.5">
                <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-teal-700">
                  <LucideMapPin class="size-4" />
                </span>
                <div>
                  <p class="text-xs font-medium text-gray-500">租用場地 {{ scheduleIndex + 1 }}</p>
                  <h3 class="text-sm font-semibold text-gray-900">{{ schedule.venueName }}</h3>
                </div>
              </header>

              <div class="space-y-4 p-4">
                <div
                  v-for="(period, periodIndex) in schedule.periods"
                  :key="`${schedule.venueId}-${periodIndex}`"
                  class="rounded-xl border p-4 transition"
                  :class="shouldShowPeriodValidation(scheduleIndex, periodIndex) && periodError(scheduleIndex, periodIndex)
                    ? 'border-red-400 bg-red-50/60 ring-2 ring-red-100'
                    : 'border-gray-200 bg-gray-50/60'"
                >
                  <div class="mb-2 flex items-center justify-between gap-3">
                    <label class="text-sm font-semibold text-gray-800">
                      隔離時段 {{ periodIndex + 1 }} <span class="text-red-500">*</span>
                    </label>
                    <button
                      v-if="schedule.periods.length > 1"
                      type="button"
                      class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                      :aria-label="`刪除 ${schedule.venueName} 隔離時段 ${periodIndex + 1}`"
                      @click="removeIsolationPeriod(scheduleIndex, periodIndex)"
                    >
                      <LucideTrash2 class="size-3.5" />
                      刪除
                    </button>
                  </div>

                  <DateTimePeriodPicker
                    :model-value="{ start: period.startTime, end: period.endTime }"
                    :unavailable-periods="unavailableIsolationPeriods(scheduleIndex, periodIndex)"
                    :min-date="isolationMinDate"
                    :max-date="isolationMaxDate"
                    :allowed-hours="fireIsolationAllowedHours"
                    :allowed-minutes-by-hour="fireIsolationAllowedMinutesByHour"
                    @update:model-value="updateIsolationPeriod(scheduleIndex, periodIndex, $event)"
                  />
                  <p v-if="shouldShowPeriodValidation(scheduleIndex, periodIndex) && periodError(scheduleIndex, periodIndex)" class="mt-1.5 text-xs text-error">
                    {{ periodError(scheduleIndex, periodIndex) }}
                  </p>
                </div>

                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-100"
                  @click="addIsolationPeriod(scheduleIndex)"
                >
                  <LucidePlus class="size-4" />
                  新增隔離時段
                </button>
              </div>
            </article>
          </div>

          <div class="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3.5">
            <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-amber-600 ring-1 ring-inset ring-amber-200">
              <LucideClock3 class="size-4" />
            </span>
            <div>
              <p class="text-sm font-semibold text-amber-900">服務時段提醒</p>
              <p class="mt-0.5 text-sm leading-5 text-amber-800">
                每日 23:00 至隔日 07:00 不提供消防隔離服務。
              </p>
            </div>
          </div>
        </FormSection>

        <!-- 木作施工 -->
        <FormSection title="木作施工" access-key="fire-isolation.woodwork" class="mt-6">
          <FormField label="是否有木作施工" name="hasWoodwork" required>
            <div class="flex items-center gap-6">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="hasWoodwork.value.value"
                  type="radio"
                  value="yes"
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">是</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="hasWoodwork.value.value"
                  type="radio"
                  value="no"
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">否</span>
              </label>
            </div>
          </FormField>

          <ConditionalField :visible="hasWoodwork.value.value === 'yes'">
            <FormField label="地面保護確認" name="woodworkFloorProtection" class="mt-4" required>
              <label class="flex items-start gap-3 cursor-pointer">
                <input
                  v-model="woodworkFloorProtection.value.value"
                  type="checkbox"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">
                  確認木作施工期間將做好地面保護措施
                </span>
              </label>
            </FormField>
          </ConditionalField>
        </FormSection>

        <!-- 特效煙霧 -->
        <FormSection title="特效煙霧" access-key="fire-isolation.smoke-effects" class="mt-6">
          <FormField label="是否使用特效煙霧" name="hasSmokeEffects" required>
            <div class="flex items-center gap-6">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="hasSmokeEffects.value.value"
                  type="radio"
                  value="yes"
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">是</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="hasSmokeEffects.value.value"
                  type="radio"
                  value="no"
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">否</span>
              </label>
            </div>
          </FormField>

          <ConditionalField :visible="hasSmokeEffects.value.value === 'yes'">
            <FormField label="滅火器配置確認" name="smokeEffectFireExtinguisher" class="mt-4" required>
              <label class="flex items-start gap-3 cursor-pointer">
                <input
                  v-model="smokeEffectFireExtinguisher.value.value"
                  type="checkbox"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">
                  確認使用煙霧特效時，現場將備妥滅火器
                </span>
              </label>
            </FormField>
          </ConditionalField>
        </FormSection>

        <!-- 消防隔離原因 -->
        <FormSection title="需啟動消防隔離的原因" access-key="fire-isolation.reasons" class="mt-6">
          <div class="space-y-3">
            <label class="flex items-center gap-3 cursor-pointer">
              <input
                v-model="reasonDust.value.value"
                type="checkbox"
                class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">批土和施工粉塵</span>
            </label>

            <label class="flex items-center gap-3 cursor-pointer">
              <input
                v-model="reasonSmoke.value.value"
                type="checkbox"
                class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">特效煙霧噴煙機和閃光</span>
            </label>

            <FormField label="其他原因" name="reasons.other">
              <textarea
                v-model="reasonOther.value.value"
                rows="2"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="如有其他原因，請說明"
              />
            </FormField>
          </div>
        </FormSection>

        <!-- 安全責任確認 -->
        <FormSection title="安全責任確認" access-key="fire-isolation.safety" class="mt-6">
          <FormField label="責任確認" name="safetyResponsibility" required>
            <label class="flex items-start gap-3 cursor-pointer">
              <input
                v-model="safetyResponsibility.value.value"
                type="checkbox"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">
                本單位了解消防隔離期間之消防安全責任由申請單位自行負責，
                並確保現場管理人員全程在場監督，如因消防隔離造成之任何損害，
                由申請單位負全責。
              </span>
            </label>
          </FormField>
        </FormSection>
      </ConditionalField>

    </form>
  </div>
</template>
