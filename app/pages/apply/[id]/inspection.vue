<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { inspectionSchema, type InspectionForm } from '~~/shared/schemas'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const { data: existing } = await useFetch(`/api/applications/${applicationId}/inspection`)
const { data: applicationData } = await useFetch(`/api/applications/${applicationId}`)

const validationSchema = toTypedSchema(inspectionSchema)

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

// Conditional visibility based on application data
const hasOutdoor = computed(() => {
  const app = applicationData.value as any
  return app?.outdoor?.hasOutdoorInstallations === 'yes'
})

const hasAdSlot = computed(() => {
  return false
})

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

// Auto-save
async function saveFn(data: InspectionForm) {
  await $fetch(`/api/applications/${applicationId}/inspection`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as InspectionForm),
  saveFn,
})

const { completionPercent } = useFormProgress(
  inspectionSchema,
  computed(() => values as Record<string, unknown>),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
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

    <!-- 進場提醒 -->
    <div class="rounded-lg border border-blue-200 bg-blue-50 p-4">
      <h4 class="mb-2 text-sm font-semibold text-blue-800">
        <LucideInfo class="inline h-4 w-4 mr-1" />
        進場提醒
      </h4>
      <ul class="space-y-1 text-xs text-blue-700">
        <li>進場前請先至場務中心報到，場務專線：(02) 2765-1388</li>
        <li>請依約定時間進場，提前到場需經場務確認</li>
        <li>進場時請攜帶相關證件以供查驗</li>
      </ul>
    </div>

    <form @submit.prevent="onSubmit" class="space-y-6">
      <!-- 進場階段 -->
      <FormSection title="進場階段" access-key="inspection.move-in">
        <div class="space-y-5">
          <FormField label="場地點交時間" name="venueHandoverTime" required help-text="最早上午 8 時">
            <input
              v-model="venueHandoverTime.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <ConditionalField :visible="hasOutdoor">
            <FormField label="戶外裝置位置點交時間" name="outdoorHandoverTime" help-text="有戶外裝置時需填寫">
              <input
                v-model="outdoorHandoverTime.value.value"
                type="datetime-local"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </FormField>
          </ConditionalField>

          <FormField label="領取設備時間" name="equipmentPickupTime">
            <input
              v-model="equipmentPickupTime.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <FormField label="接電時間" name="powerConnectionTime" help-text="最早上午 10 時">
            <input
              v-model="powerConnectionTime.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <FormField label="接網路時間" name="networkConnectionTime" help-text="最早上午 10 時">
            <input
              v-model="networkConnectionTime.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <ConditionalField :visible="hasAdSlot">
            <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <FormField label="上刊時間" name="adPublishTime" help-text="有付費宣傳版位時需填寫">
                <input
                  v-model="adPublishTime.value.value"
                  type="datetime-local"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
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
            </div>
          </ConditionalField>
        </div>
      </FormSection>

      <!-- 活動期間 -->
      <FormSection title="活動期間" access-key="inspection.event">
        <FormField label="場地安檢時間" name="safetyInspectionTime" required help-text="消防安全和動線檢核，約需 30 分鐘">
          <input
            v-model="safetyInspectionTime.value.value"
            type="datetime-local"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </FormField>
      </FormSection>

      <!-- 撤場階段 -->
      <FormSection title="撤場階段" access-key="inspection.move-out">
        <div class="space-y-5">
          <FormField label="斷網路時間" name="networkDisconnectTime">
            <input
              v-model="networkDisconnectTime.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <FormField label="斷電時間" name="powerDisconnectTime" help-text="斷電不影響場燈和空調">
            <input
              v-model="powerDisconnectTime.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <ConditionalField :visible="hasAdSlot">
            <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <FormField label="下刊時間" name="adUnpublishTime">
                <input
                  v-model="adUnpublishTime.value.value"
                  type="datetime-local"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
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
            </div>
          </ConditionalField>

          <FormField label="歸還設備時間" name="equipmentReturnTime">
            <input
              v-model="equipmentReturnTime.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <FormField label="場地點回時間" name="venueReturnTime" required help-text="最晚 22 時">
            <input
              v-model="venueReturnTime.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>
        </div>
      </FormSection>

    </form>
  </div>
</template>
