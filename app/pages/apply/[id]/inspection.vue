<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import FormDateTimeInput from '~/components/form/FormDateTimeInput.vue'
import { createInspectionSchema, type InspectionForm } from '~~/shared/schemas'
import { calculateInspectionCompletionPercent } from '~~/shared/utils/inspection-progress'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const { data: existing } = await useFetch(`/api/applications/${applicationId}/inspection`)
const { data: applicationData } = await useFetch(`/api/applications/${applicationId}`)

// Conditional visibility based on application data
const hasOutdoor = computed(() => {
  const app = applicationData.value as any
  return app?.outdoor?.hasOutdoorInstallations === 'yes'
})

const hasAdSlot = computed(() => {
  return false
})

const validationSchema = toTypedSchema(createInspectionSchema({
  requiresOutdoorHandover: hasOutdoor.value,
  requiresAdSchedule: hasAdSlot.value,
}))

const emptyInspectionValues: InspectionForm = {
  venueHandoverTime: '',
  outdoorHandoverTime: '',
  equipmentPickupTime: '',
  powerConnectionTime: '',
  networkConnectionTime: '',
  adPublishTime: '',
  adPublishLocation: '',
  safetyInspectionTime: '',
  networkDisconnectTime: '',
  powerDisconnectTime: '',
  adUnpublishTime: '',
  adUnpublishLocation: '',
  equipmentReturnTime: '',
  venueReturnTime: '',
}

const dateTimeFields = new Set<keyof InspectionForm>([
  'venueHandoverTime',
  'outdoorHandoverTime',
  'equipmentPickupTime',
  'powerConnectionTime',
  'networkConnectionTime',
  'adPublishTime',
  'safetyInspectionTime',
  'networkDisconnectTime',
  'powerDisconnectTime',
  'adUnpublishTime',
  'equipmentReturnTime',
  'venueReturnTime',
])

function normalizeDateTimeLocal(value: unknown) {
  if (typeof value !== 'string') return ''

  const trimmed = value.trim()
  if (!trimmed) return ''

  const directMatch = trimmed.replace(' ', 'T').match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/)
  if (directMatch) return directMatch[1]

  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) return trimmed

  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return localDate.toISOString().slice(0, 16)
}

function normalizeInspectionValues(input: unknown): InspectionForm {
  const source = input && typeof input === 'object'
    ? input as Partial<Record<keyof InspectionForm, unknown>>
    : {}

  return (Object.keys(emptyInspectionValues) as Array<keyof InspectionForm>).reduce((values, key) => {
    const value = source[key]
    values[key] = dateTimeFields.has(key)
      ? normalizeDateTimeLocal(value)
      : typeof value === 'string' ? value : ''
    return values
  }, { ...emptyInspectionValues })
}

const { handleSubmit, values, setValues } = useForm<InspectionForm>({
  validationSchema,
  initialValues: normalizeInspectionValues(existing.value),
})

watch(existing, (next) => {
  setValues(normalizeInspectionValues(next), false)
}, { immediate: true })

// Fields
const venueHandoverTime = useField<string>('venueHandoverTime')
const outdoorHandoverTime = useField<string>('outdoorHandoverTime')
const equipmentPickupTime = useField<string>('equipmentPickupTime')
const powerConnectionTime = useField<string>('powerConnectionTime')
const networkConnectionTime = useField<string>('networkConnectionTime')
const adPublishTime = useField<string>('adPublishTime')
const adPublishLocation = useField<string>('adPublishLocation')
const safetyInspectionTime = useField<string>('safetyInspectionTime')
const networkDisconnectTime = useField<string>('networkDisconnectTime')
const powerDisconnectTime = useField<string>('powerDisconnectTime')
const adUnpublishTime = useField<string>('adUnpublishTime')
const adUnpublishLocation = useField<string>('adUnpublishLocation')
const equipmentReturnTime = useField<string>('equipmentReturnTime')
const venueReturnTime = useField<string>('venueReturnTime')

const inspectionProgressData = computed(() => ({
  venueHandoverTime: values.venueHandoverTime,
  outdoorHandoverTime: values.outdoorHandoverTime,
  equipmentPickupTime: values.equipmentPickupTime,
  powerConnectionTime: values.powerConnectionTime,
  networkConnectionTime: values.networkConnectionTime,
  adPublishTime: values.adPublishTime,
  safetyInspectionTime: values.safetyInspectionTime,
  networkDisconnectTime: values.networkDisconnectTime,
  powerDisconnectTime: values.powerDisconnectTime,
  adUnpublishTime: values.adUnpublishTime,
  equipmentReturnTime: values.equipmentReturnTime,
  venueReturnTime: values.venueReturnTime,
}))

const liveStepperProgress = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${applicationId}`,
  () => ({}),
)

watch(
  inspectionProgressData,
  (inspectionData) => {
    liveStepperProgress.value = {
      ...liveStepperProgress.value,
      inspection: inspectionData,
    }
  },
  { deep: true, immediate: true },
)

// Auto-save
async function saveFn(data: InspectionForm, validateStep = false) {
  await $fetch(`/api/applications/${applicationId}/inspection${validateStep ? '?validate=1' : ''}`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as InspectionForm),
  saveFn,
})

const completionPercent = computed(() =>
  calculateInspectionCompletionPercent(inspectionProgressData.value, {
    hasOutdoor: hasOutdoor.value,
    hasAdSlot: hasAdSlot.value,
  }),
)

const inspectionNoticeItems = [
  '此表由單位先行預估，實際時間以技術會議約定為主。',
  '如欲更改時間請先與維運承辦確認。',
  '現場聯繫請撥打場務專線：0982-488-166。',
]

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues, true)
  navigateTo(`/apply/${applicationId}/faq`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="flex items-center gap-3 text-2xl font-bold text-gray-900">
          園區檢核時間
          <span
            class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="completionPercent >= 100 ? 'bg-success/10 text-success' : 'bg-secondary-100 text-secondary-700'"
          >
            {{ completionPercent }}%
          </span>
        </h1>
        <p class="mt-1 text-sm text-gray-500">設定進場、檢查及撤場時間</p>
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

    <form class="space-y-6" @submit.prevent="onSubmit">
      <!-- 進場階段 -->
      <FormSection title="進場階段" access-key="inspection.move-in">
        <div class="grid grid-cols-1 gap-x-5 gap-y-4 lg:grid-cols-2">
          <FormField label="場地點交時間" name="venueHandoverTime" required help-text="最早上午 8 時">
            <FormDateTimeInput
              v-model="venueHandoverTime.value.value"
              required
            />
          </FormField>

          <FormField
            v-if="hasOutdoor"
            label="戶外裝置位置點交時間"
            name="outdoorHandoverTime"
            help-text="有戶外裝置時需填寫"
            required
          >
            <FormDateTimeInput
              v-model="outdoorHandoverTime.value.value"
              required
            />
          </FormField>

          <FormField label="領取設備時間" name="equipmentPickupTime" required>
            <FormDateTimeInput
              v-model="equipmentPickupTime.value.value"
              required
            />
          </FormField>

          <FormField label="接電時間" name="powerConnectionTime" required help-text="最早上午 10 時">
            <FormDateTimeInput
              v-model="powerConnectionTime.value.value"
              required
            />
          </FormField>

          <FormField label="接網路時間" name="networkConnectionTime" required help-text="最早上午 10 時">
            <FormDateTimeInput
              v-model="networkConnectionTime.value.value"
              required
            />
          </FormField>

          <template v-if="hasAdSlot">
            <FormField label="上刊時間" name="adPublishTime" required help-text="有付費宣傳版位時需填寫">
              <FormDateTimeInput
                v-model="adPublishTime.value.value"
                required
              />
            </FormField>

            <FormField label="上刊位置" name="adPublishLocation">
              <input
                v-model="adPublishLocation.value.value"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入上刊位置"
              />
            </FormField>
          </template>
        </div>
      </FormSection>

      <!-- 活動期間 -->
      <FormSection title="活動期間" access-key="inspection.event">
        <FormField label="場地安檢時間" name="safetyInspectionTime" required help-text="消防安全和動線檢核，約需 30 分鐘">
          <FormDateTimeInput
            v-model="safetyInspectionTime.value.value"
            required
          />
        </FormField>
      </FormSection>

      <!-- 撤場階段 -->
      <FormSection title="撤場階段" access-key="inspection.move-out">
        <div class="grid grid-cols-1 gap-x-5 gap-y-4 lg:grid-cols-2">
          <FormField label="斷網路時間" name="networkDisconnectTime" required>
            <FormDateTimeInput
              v-model="networkDisconnectTime.value.value"
              required
            />
          </FormField>

          <FormField label="斷電時間" name="powerDisconnectTime" required help-text="斷電不影響場燈和空調">
            <FormDateTimeInput
              v-model="powerDisconnectTime.value.value"
              required
            />
          </FormField>

          <template v-if="hasAdSlot">
            <FormField label="下刊時間" name="adUnpublishTime" required>
              <FormDateTimeInput
                v-model="adUnpublishTime.value.value"
                required
              />
            </FormField>

            <FormField label="下刊位置" name="adUnpublishLocation">
              <input
                v-model="adUnpublishLocation.value.value"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入下刊位置"
              />
            </FormField>
          </template>

          <FormField label="歸還設備時間" name="equipmentReturnTime" required>
            <FormDateTimeInput
              v-model="equipmentReturnTime.value.value"
              required
            />
          </FormField>

          <FormField label="場地點回時間" name="venueReturnTime" required help-text="最晚 22 時">
            <FormDateTimeInput
              v-model="venueReturnTime.value.value"
              required
            />
          </FormField>
        </div>
      </FormSection>

      <FormSection title="注意事項" :collapsible="false">
        <div class="-mt-1">
          <ol class="divide-y divide-neutral-100">
            <li
              v-for="(item, index) in inspectionNoticeItems"
              :key="item"
              class="flex items-start gap-3 py-4 first:pt-0 last:pb-0"
            >
              <span class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-700 ring-1 ring-inset ring-teal-100">
                {{ index + 1 }}
              </span>
              <p class="min-w-0 flex-1 text-sm leading-6 text-neutral-700">
                {{ item }}
              </p>
            </li>
          </ol>
        </div>
      </FormSection>

    </form>
  </div>
</template>
