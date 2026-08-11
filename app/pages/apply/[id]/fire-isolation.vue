<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import DateTimeRangePicker from '~/components/form/DateTimeRangePicker.vue'
import { getVenueById } from '~~/shared/constants/venues'
import { fireIsolationSchema, type FireIsolationForm } from '~~/shared/schemas'
import { calculateFireIsolationCompletionPercent } from '~~/shared/utils/fire-isolation-progress'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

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

const existingFireIsolation = existing.value && typeof existing.value === 'object'
  ? existing.value as Partial<FireIsolationForm>
  : null
const existingSiteManager = existingFireIsolation?.siteManager
const existingReasons = existingFireIsolation?.reasons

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
  isolationStartTime: normalizeDateTimeLocal(existingFireIsolation?.isolationStartTime),
  isolationEndTime: normalizeDateTimeLocal(existingFireIsolation?.isolationEndTime),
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

const { handleSubmit, values } = useForm<FireIsolationForm>({
  validationSchema,
  initialValues,
})

const basicInfoActivityName = computed(() => {
  const info = basicInfo.value as { activityName?: unknown } | null
  return normalizeString(info?.activityName)
})

const basicInfoActivityLocation = computed(() => {
  const info = basicInfo.value as { venueIds?: unknown } | null
  const venueIds = Array.isArray(info?.venueIds)
    ? info.venueIds.filter((venueId): venueId is string => typeof venueId === 'string')
    : []

  return venueIds
    .map(venueId => getVenueById(venueId)?.name ?? venueId)
    .join('、')
})

// Auto-fill from basic info
watchEffect(() => {
  if (values.needsFireIsolation !== true) return

  values.activityName = basicInfoActivityName.value
  values.activityLocation = basicInfoActivityLocation.value
})

// Fields
const needsFireIsolation = useField<boolean | null>('needsFireIsolation')
const siteManagerName = useField<string>('siteManager.name')
const siteManagerPhone = useField<string>('siteManager.phone')
const isolationStartTime = useField<string>('isolationStartTime')
const isolationEndTime = useField<string>('isolationEndTime')
const isolationTimeRange = computed({
  get: () => ({
    start: isolationStartTime.value.value ?? '',
    end: isolationEndTime.value.value ?? '',
  }),
  set: (range: { start: string, end: string }) => {
    isolationStartTime.value.value = range.start
    isolationEndTime.value.value = range.end
  },
})
const reasonDust = useField<boolean>('reasons.dustAndConstruction')
const reasonSmoke = useField<boolean>('reasons.smokeAndFlash')
const reasonOther = useField<string>('reasons.other')
const hasWoodwork = useField<string>('hasWoodwork')
const woodworkFloorProtection = useField<boolean>('woodworkFloorProtection')
const hasSmokeEffects = useField<string>('hasSmokeEffects')
const smokeEffectFireExtinguisher = useField<boolean>('smokeEffectFireExtinguisher')
const safetyResponsibility = useField<boolean>('safetyResponsibility')

const fireIsolationProgressData = computed(() => ({
  needsFireIsolation: values.needsFireIsolation,
  siteManager: {
    name: values.siteManager?.name,
    phone: values.siteManager?.phone,
  },
  isolationStartTime: values.isolationStartTime,
  isolationEndTime: values.isolationEndTime,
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
async function saveFn(data: FireIsolationForm) {
  await $fetch(`/api/applications/${applicationId}/fire-isolation`, {
    method: 'PUT',
    body: data,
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
  await saveFn(formValues)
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
          <FormField label="隔離起迄時間" name="isolationStartTime" required>
            <DateTimeRangePicker
              v-model="isolationTimeRange"
              :allowed-hours="fireIsolationAllowedHours"
              :allowed-minutes-by-hour="fireIsolationAllowedMinutesByHour"
              required
            />
            <p v-if="isolationEndTime.errorMessage.value" class="mt-1 text-xs text-error">
              {{ isolationEndTime.errorMessage.value }}
            </p>
          </FormField>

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
