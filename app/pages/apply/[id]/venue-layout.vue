<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { venueLayoutSchema, type VenueLayoutForm } from '~~/shared/schemas'
import { normalizeVenueId, VENUES } from '~~/shared/constants/venues'
import {
  calculateVenueLayoutCompletionPercent,
  requiresVenueLayoutSafetyChecklist,
} from '~~/shared/utils/venue-layout-progress'
import type { FileInfo } from '~/components/form/FileUpload.vue'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()

const { data: existing } = await useFetch(`/api/applications/${applicationId}/venue-layout`)
const { data: basicInfo } = await useFetch(`/api/applications/${applicationId}/basic-info`)

const selectedVenueIds = computed(() => {
  const venueIds = (basicInfo.value as any)?.venueIds
  if (!Array.isArray(venueIds)) return []

  return [...new Set(
    venueIds
      .filter((venueId): venueId is string => typeof venueId === 'string')
      .map(normalizeVenueId),
  )]
})

const hasWarehouseOrLargeVenue = computed(() =>
  requiresVenueLayoutSafetyChecklist(selectedVenueIds.value),
)

const hasOutdoorVenue = computed(() => {
  return selectedVenueIds.value.some((id: string) => {
    const venue = VENUES.find(v => v.id === id)
    return venue?.category === 'outdoor'
  })
})

const validationSchema = toTypedSchema(venueLayoutSchema)

const defaultValues: VenueLayoutForm = {
  floorPlanFileId: '',
  elevationPlanFileId: '',
  safetyChecklist: {
    equipmentUnobstructed: false,
    coveredPartitionSmokeDetector: false,
    emergencyEquipmentConfigured: false,
    flameRetardantMaterials: false,
    escapeRoutesClear: false,
  },
  hasEntranceDisplay: '',
  entranceDisplayFileId: '',
  securitySensorAware: false,
  hasQueuingPlan: '',
  estimatedDailyAttendance: '',
  queuingPlanFileId: '',
  queuingAwayFromWarehouse5: false,
  outdoorMarket: {
    hasRainPlan: false,
    rainCancellationPolicy: '',
    cancellationAnnouncementLocation: '',
    queuingOverflow: false,
    volumeAware: false,
    waterPoolAware: false,
    nightCleanup: false,
    fireExtinguisher: false,
    stageAudience: false,
  },
}

function sanitize(input: any): VenueLayoutForm {
  if (!input) return defaultValues
  const merged: any = { ...defaultValues, ...input }
  merged.safetyChecklist = Object.fromEntries(
    Object.keys(defaultValues.safetyChecklist).map(key => [
      key,
      input.safetyChecklist?.[key] === true,
    ]),
  )
  merged.outdoorMarket = { ...defaultValues.outdoorMarket, ...(input.outdoorMarket ?? {}) }
  for (const k of Object.keys(merged)) {
    if (merged[k] === null) merged[k] = (defaultValues as any)[k]
  }
  if (!['yes', 'no', ''].includes(merged.hasEntranceDisplay)) {
    merged.hasEntranceDisplay = ''
  }
  if (merged.hasEntranceDisplay === 'no') {
    merged.securitySensorAware = false
  }
  if (merged.hasQueuingPlan === 'no') {
    merged.queuingAwayFromWarehouse5 = false
  }
  for (const k of Object.keys(merged.outdoorMarket)) {
    if (merged.outdoorMarket[k] == null) merged.outdoorMarket[k] = (defaultValues.outdoorMarket as any)[k]
  }
  return merged
}

const { handleSubmit, values, setValues } = useForm<VenueLayoutForm>({
  validationSchema,
  initialValues: sanitize(existing.value),
})

const liveStepperProgress = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${applicationId}`,
  () => ({}),
)

const venueLayoutProgressData = computed(() => ({
  floorPlanFileId: values.floorPlanFileId,
  safetyChecklist: { ...(values.safetyChecklist ?? {}) },
  hasEntranceDisplay: values.hasEntranceDisplay,
  entranceDisplayFileId: values.entranceDisplayFileId,
  securitySensorAware: values.securitySensorAware,
  hasQueuingPlan: values.hasQueuingPlan,
  estimatedDailyAttendance: values.estimatedDailyAttendance,
  queuingPlanFileId: values.queuingPlanFileId,
  queuingAwayFromWarehouse5: values.queuingAwayFromWarehouse5,
}))

watch(
  venueLayoutProgressData,
  (venueLayoutData) => {
    const basicInfoData = basicInfo.value && typeof basicInfo.value === 'object'
      ? basicInfo.value as Record<string, unknown>
      : {}

    liveStepperProgress.value = {
      ...liveStepperProgress.value,
      'basic-info': basicInfoData,
      'venue-layout': venueLayoutData,
    }
  },
  { deep: true, immediate: true },
)

// Fields
const floorPlanFileId = useField<string>('floorPlanFileId')
const elevationPlanFileId = useField<string>('elevationPlanFileId')

const hasEntranceDisplay = useField<string>('hasEntranceDisplay')
const entranceDisplayFileId = useField<string>('entranceDisplayFileId')
const securitySensorAware = useField<boolean>('securitySensorAware')

const hasQueuingPlan = useField<string>('hasQueuingPlan')
const estimatedDailyAttendance = useField<number | ''>('estimatedDailyAttendance')
const queuingPlanFileId = useField<string>('queuingPlanFileId')
const queuingAwayFromWarehouse5 = useField<boolean>('queuingAwayFromWarehouse5')

watch(
  () => hasEntranceDisplay.value.value,
  (selection) => {
    if (selection === 'no') {
      securitySensorAware.value.value = false
    }
  },
  { immediate: true },
)

watch(
  () => hasQueuingPlan.value.value,
  (selection) => {
    if (selection !== 'yes') {
      estimatedDailyAttendance.value.value = ''
      queuingAwayFromWarehouse5.value.value = false
    }
  },
  { immediate: true },
)

// Safety checklist fields
const safetyFields = {
  equipmentUnobstructed: useField<boolean>('safetyChecklist.equipmentUnobstructed'),
  coveredPartitionSmokeDetector: useField<boolean>('safetyChecklist.coveredPartitionSmokeDetector'),
  emergencyEquipmentConfigured: useField<boolean>('safetyChecklist.emergencyEquipmentConfigured'),
  flameRetardantMaterials: useField<boolean>('safetyChecklist.flameRetardantMaterials'),
  escapeRoutesClear: useField<boolean>('safetyChecklist.escapeRoutesClear'),
}

// Outdoor market fields
const outdoorRainPlan = useField<boolean>('outdoorMarket.hasRainPlan')
const outdoorRainPolicy = useField<string>('outdoorMarket.rainCancellationPolicy')
const outdoorCancellationLocation = useField<string>('outdoorMarket.cancellationAnnouncementLocation')
const outdoorQueuingOverflow = useField<boolean>('outdoorMarket.queuingOverflow')
const outdoorVolumeAware = useField<boolean>('outdoorMarket.volumeAware')
const outdoorWaterPool = useField<boolean>('outdoorMarket.waterPoolAware')
const outdoorNightCleanup = useField<boolean>('outdoorMarket.nightCleanup')
const outdoorFireExtinguisher = useField<boolean>('outdoorMarket.fireExtinguisher')
const outdoorStageAudience = useField<boolean>('outdoorMarket.stageAudience')

const safetyChecklistLabels: Record<string, string> = {
  equipmentUnobstructed: '場地內消防栓、機電設備、機房、空調開關前無遮蔽。',
  coveredPartitionSmokeDetector: '有頂蓋之獨立隔間應自行增設偵煙住警器，並預留隔間面積2%的直通透氣孔。',
  emergencyEquipmentConfigured: '避難方向指示燈、緊急照明燈、滅火器等，應依消防法規於明顯處配置，不足數量應自行增設。',
  flameRetardantMaterials: '室內空間使用窗簾、布幕、地毯、人工草皮，應依「防焰性能認證實施要點」處理，現場物件均須檢附防焰標章。',
  escapeRoutesClear: '逃生通道寬度皆維持 150 公分以上淨空通道，並保留前後逃生門暢通。',
}

function getStepValidationMessages(data: VenueLayoutForm) {
  const messages: string[] = []

  if (!data.floorPlanFileId) {
    messages.push('請上傳平面圖。')
  }
  if (hasWarehouseOrLargeVenue.value) {
    const uncheckedSafetyItems = Object.values(data.safetyChecklist ?? {}).filter((checked) => !checked)
    if (uncheckedSafetyItems.length > 0) {
      messages.push('請完成所有場地自我檢核項目。')
    }
  }

  if (!data.hasEntranceDisplay) {
    messages.push('請選擇是否設置入口意象/戶外裝置。')
  }
  if (data.hasEntranceDisplay === 'yes') {
    if (!data.entranceDisplayFileId) {
      messages.push('請上傳設計圖說。')
    }
    if (!data.securitySensorAware) {
      messages.push('請勾選入口意象/戶外裝置可行性確認。')
    }
  }

  if (!data.hasQueuingPlan) {
    messages.push('請選擇是否有排隊動線規劃圖。')
  }
  if (data.hasQueuingPlan === 'yes') {
    if (
      typeof data.estimatedDailyAttendance !== 'number'
      || !Number.isInteger(data.estimatedDailyAttendance)
      || data.estimatedDailyAttendance < 1
    ) {
      messages.push('請填寫本次活動預估人次（人/日）。')
    }
    if (!data.queuingPlanFileId) {
      messages.push('請上傳排隊動線規劃圖。')
    }
    if (!data.queuingAwayFromWarehouse5) {
      messages.push('請勾選排隊動線可行性確認。')
    }
  }

  return [...new Set(messages)]
}

function showRequiredNotification(messages: string[]) {
  if (messages.length === 0) return
  notificationStore.add(
    'warning',
    '請完成必填項目',
    messages.join('\n'),
    7000,
  )
}

function getApiValidationMessages(error: any) {
  const errors = error?.data?.errors
  if (!errors || typeof errors !== 'object') return ['儲存失敗，請稍後再試。']

  return Object.values(errors)
    .flatMap((item) => Array.isArray(item) ? item : [item])
    .filter((item): item is string => typeof item === 'string' && item.length > 0)
}

async function resolveFileInfo(file: FileInfo) {
  if (!file.id) return file
  const metadata = await $fetch<FileInfo & { filename?: string }>(`/api/files/${file.id}`)
  return {
    ...file,
    ...metadata,
    name: metadata.name ?? metadata.filename ?? file.name,
  }
}

async function openPdfPreview(file: FileInfo) {
  try {
    const previewFile = await resolveFileInfo(file)
    if (previewFile.mimeType !== 'application/pdf' && !previewFile.name.toLowerCase().endsWith('.pdf')) {
      notificationStore.add('warning', '無法預覽', '目前僅支援 PDF 檔案預覽。', 5000)
      return
    }

    if (!previewFile.url) {
      notificationStore.add('warning', '無法預覽', '找不到可預覽的檔案連結。', 5000)
      return
    }

    window.open(previewFile.url, '_blank', 'noopener,noreferrer')
  } catch (error: any) {
    notificationStore.add('error', '無法預覽', error?.data?.message || '取得檔案資訊失敗。', 5000)
  }
}

async function downloadUploadedFile(file: FileInfo) {
  try {
    const targetFile = await resolveFileInfo(file)
    const downloadUrl = targetFile.downloadUrl ?? targetFile.url

    if (!downloadUrl) {
      notificationStore.add('warning', '無法下載', '找不到可下載的檔案連結。', 5000)
      return
    }

    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = targetFile.name
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    link.remove()
  } catch (error: any) {
    notificationStore.add('error', '無法下載', error?.data?.message || '取得檔案資訊失敗。', 5000)
  }
}

// Auto-save
async function saveFn(data: VenueLayoutForm, validateStep = false) {
  await $fetch(`/api/applications/${applicationId}/venue-layout${validateStep ? '?validate=1' : ''}`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as VenueLayoutForm),
  saveFn,
})

const completionPercent = computed(() =>
  calculateVenueLayoutCompletionPercent(venueLayoutProgressData.value, selectedVenueIds.value),
)

// Navigation
const onSubmit = handleSubmit(
  async (formValues) => {
    const messages = getStepValidationMessages(formValues)
    if (messages.length > 0) {
      showRequiredNotification(messages)
      return
    }

    try {
      await saveFn(formValues, true)
      await navigateTo(`/apply/${applicationId}/personnel`)
    } catch (error) {
      console.error('[venue-layout] submit failed:', error)
      showRequiredNotification(getApiValidationMessages(error))
    }
  },
  ({ errors }) => {
    console.warn('[venue-layout] validation failed:', errors)
    showRequiredNotification(Object.values(errors).filter((message): message is string => Boolean(message)))
  },
)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="flex items-center gap-3 text-2xl font-bold text-gray-900">
          場地配置
          <span
            class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="completionPercent >= 100 ? 'bg-success/10 text-success' : 'bg-secondary-100 text-secondary-700'"
          >
            {{ completionPercent }}%
          </span>
        </h1>
        <p class="mt-1 text-sm text-gray-500">請上傳場地配置相關圖面</p>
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
      <!-- 場地配置圖面 -->
      <FormSection
        title="場地配置圖面"
        description="請上傳平面圖，其他圖說可依需求提供"
        :collapsible="false"
      >
        <FormField label="平面圖" name="floorPlanFileId" access-key="venue-layout.floor-plan" required>
          <FileUpload
            v-model="floorPlanFileId.value.value"
            :application-id="applicationId"
            accept=".pdf,.jpg,.png"
            label="上傳平面圖"
            @preview="openPdfPreview"
            @download="downloadUploadedFile"
          />
        </FormField>

        <FormField label="立面圖、示意圖或其他說明" name="elevationPlanFileId" access-key="venue-layout.elevation-plan">
          <FileUpload
            v-model="elevationPlanFileId.value.value"
            :application-id="applicationId"
            accept=".pdf,.jpg,.png"
            label="上傳立面圖、示意圖或其他說明"
            @preview="openPdfPreview"
            @download="downloadUploadedFile"
          />
        </FormField>
      </FormSection>

      <!-- 場地自我檢核 (conditional) -->
      <ConditionalField :visible="hasWarehouseOrLargeVenue">
        <FormSection
          title="場地自我檢核"
          access-key="venue-layout.safety-checklist"
          :collapsible="false"
          description="以下項目需活動單位全部勾選確認"
        >
          <div class="space-y-3">
            <label
              v-for="(field, key) in safetyFields"
              :key="key"
              class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 transition-colors hover:bg-gray-50"
            >
              <input
                type="checkbox"
                v-model="field.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">
                {{ safetyChecklistLabels[key] }}
                <span class="text-error">*</span>
              </span>
            </label>
          </div>
        </FormSection>
      </ConditionalField>

      <!-- 入口意象/戶外裝置 -->
      <FormSection title="入口意象/戶外裝置" access-key="venue-layout.entrance-display" :collapsible="false">
        <FormField label="是否設置入口意象/戶外裝置" name="hasEntranceDisplay" required>
          <div class="flex gap-4">
            <label class="flex items-center gap-2">
              <input
                type="radio"
                v-model="hasEntranceDisplay.value.value"
                value="yes"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">是</span>
            </label>
            <label class="flex items-center gap-2">
              <input
                type="radio"
                v-model="hasEntranceDisplay.value.value"
                value="no"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">否</span>
            </label>
          </div>
        </FormField>

        <ConditionalField :visible="hasEntranceDisplay.value.value === 'yes'">
          <div class="space-y-4">
            <FormField label="設計圖說" name="entranceDisplayFileId" required>
              <FileUpload
                v-model="entranceDisplayFileId.value.value"
                :application-id="applicationId"
                accept=".pdf,.jpg,.png"
                label="上傳設計圖說"
                @preview="openPdfPreview"
                @download="downloadUploadedFile"
              />
            </FormField>

            <label class="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <input
                type="checkbox"
                v-model="securitySensorAware.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-amber-800">
                申請單位設置門口意象、入口主視覺或戶外裝置等設計，應先與園區確認是否可行。
                <span class="text-error">*</span>
              </span>
            </label>
          </div>
        </ConditionalField>
      </FormSection>

      <!-- 排隊動線規劃圖 -->
      <FormSection title="排隊動線規劃圖" access-key="venue-layout.queuing-plan" :collapsible="false">
        <FormField label="是否有排隊動線規劃圖" name="hasQueuingPlan" required>
          <div class="flex gap-4">
            <label class="flex items-center gap-2">
              <input
                type="radio"
                v-model="hasQueuingPlan.value.value"
                value="yes"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">是</span>
            </label>
            <label class="flex items-center gap-2">
              <input
                type="radio"
                v-model="hasQueuingPlan.value.value"
                value="no"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">否</span>
            </label>
          </div>
        </FormField>

        <ConditionalField :visible="hasQueuingPlan.value.value === 'yes'">
          <div class="space-y-4">
            <FormField label="本次活動預估人次（人/日）" name="estimatedDailyAttendance" required>
              <input
                v-model.number="estimatedDailyAttendance.value.value"
                type="number"
                min="1"
                max="4294967295"
                step="1"
                inputmode="numeric"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請填寫每日預估人次"
              />
            </FormField>

            <FormField label="排隊動線規劃圖" name="queuingPlanFileId" required>
              <FileUpload
                v-model="queuingPlanFileId.value.value"
                :application-id="applicationId"
                accept=".pdf,.jpg,.png"
                label="上傳排隊動線規劃圖"
                @preview="openPdfPreview"
                @download="downloadUploadedFile"
              />
            </FormField>

            <label class="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <input
                type="checkbox"
                v-model="queuingAwayFromWarehouse5.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-amber-800">
                申請單位規畫之排隊動線範圍，應先與園區確認是否可行。
                <span class="text-error">*</span>
              </span>
            </label>
          </div>
        </ConditionalField>
      </FormSection>

      <!-- 戶外市集 (conditional) -->
      <ConditionalField :visible="hasOutdoorVenue">
        <FormSection
          title="戶外市集"
          access-key="venue-layout.outdoor-market"
          description="使用戶外場地時，請確認以下事項"
          :collapsible="false"
        >
          <div class="space-y-4">
            <div>
              <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
                <input
                  type="checkbox"
                  v-model="outdoorRainPlan.value.value"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">已備妥雨天備案</span>
              </label>

              <ConditionalField :visible="outdoorRainPlan.value.value">
                <div class="ml-7 mt-4 space-y-4">
                  <FormField label="雨天取消政策" name="outdoorMarket.rainCancellationPolicy" required>
                    <textarea
                      v-model="outdoorRainPolicy.value.value"
                      rows="2"
                      class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      placeholder="請說明雨天取消或異動的方案"
                    />
                  </FormField>

                  <FormField label="取消公告發佈位置" name="outdoorMarket.cancellationAnnouncementLocation" required>
                    <input
                      v-model="outdoorCancellationLocation.value.value"
                      type="text"
                      class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      placeholder="例如：官方網站、Facebook粉專"
                    />
                  </FormField>
                </div>
              </ConditionalField>
            </div>

            <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
              <input
                type="checkbox"
                v-model="outdoorQueuingOverflow.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">排隊動線不會溢出到園區主要通道</span>
            </label>

            <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
              <input
                type="checkbox"
                v-model="outdoorVolumeAware.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">音量不超過園區規定標準</span>
            </label>

            <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
              <input
                type="checkbox"
                v-model="outdoorWaterPool.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">已知悉園區內生態池注意事項</span>
            </label>

            <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
              <input
                type="checkbox"
                v-model="outdoorNightCleanup.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">活動結束後當晚完成場地清潔</span>
            </label>

            <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
              <input
                type="checkbox"
                v-model="outdoorFireExtinguisher.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">已備妥滅火器</span>
            </label>

            <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
              <input
                type="checkbox"
                v-model="outdoorStageAudience.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">舞台與觀眾席已規劃安全距離</span>
            </label>
          </div>
        </FormSection>
      </ConditionalField>

    </form>
  </div>
</template>
