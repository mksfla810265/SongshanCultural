<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { venueLayoutSchema, type VenueLayoutForm } from '~~/shared/schemas'
import { VENUES } from '~~/shared/constants/venues'
import type { FileInfo } from '~/components/form/FileUpload.vue'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()

const { data: existing } = await useFetch(`/api/applications/${applicationId}/venue-layout`)
const { data: basicInfo } = await useFetch(`/api/applications/${applicationId}/basic-info`)

const selectedVenueIds = computed(() => (basicInfo.value as any)?.venueIds ?? [])

const hasWarehouseOrLargeVenue = computed(() => {
  return selectedVenueIds.value.some((id: string) => {
    const venue = VENUES.find(v => v.id === id)
    return venue && (venue.id.startsWith('warehouse') || venue.id === 'multi-function-hall' || venue.id.startsWith('north-') || venue.id.startsWith('south-'))
  })
})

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
    fireExtinguisherClear: false,
    mechanicalRoomClear: false,
    acSwitchAccessible: false,
    corridorWidth: false,
    emergencyExitWidth: false,
    emergencyLighting: false,
    smokeDetectorClearance: false,
    stageHeightLimit: false,
  },
  hasEntranceDisplay: '',
  entranceDisplayFileId: '',
  securitySensorAware: false,
  hasQueuingPlan: '',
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
  merged.safetyChecklist = { ...defaultValues.safetyChecklist, ...(input.safetyChecklist ?? {}) }
  merged.outdoorMarket = { ...defaultValues.outdoorMarket, ...(input.outdoorMarket ?? {}) }
  for (const k of Object.keys(merged)) {
    if (merged[k] === null) merged[k] = (defaultValues as any)[k]
  }
  if (!['yes', 'no', ''].includes(merged.hasEntranceDisplay)) {
    merged.hasEntranceDisplay = ''
  }
  for (const k of Object.keys(merged.safetyChecklist)) {
    if (merged.safetyChecklist[k] == null) merged.safetyChecklist[k] = false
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

// Fields
const floorPlanFileId = useField<string>('floorPlanFileId')
const elevationPlanFileId = useField<string>('elevationPlanFileId')

const hasEntranceDisplay = useField<string>('hasEntranceDisplay')
const entranceDisplayFileId = useField<string>('entranceDisplayFileId')
const securitySensorAware = useField<boolean>('securitySensorAware')

const hasQueuingPlan = useField<string>('hasQueuingPlan')
const queuingPlanFileId = useField<string>('queuingPlanFileId')
const queuingAwayFromWarehouse5 = useField<boolean>('queuingAwayFromWarehouse5')

// Safety checklist fields
const safetyFields = {
  fireExtinguisherClear: useField<boolean>('safetyChecklist.fireExtinguisherClear'),
  mechanicalRoomClear: useField<boolean>('safetyChecklist.mechanicalRoomClear'),
  acSwitchAccessible: useField<boolean>('safetyChecklist.acSwitchAccessible'),
  corridorWidth: useField<boolean>('safetyChecklist.corridorWidth'),
  emergencyExitWidth: useField<boolean>('safetyChecklist.emergencyExitWidth'),
  emergencyLighting: useField<boolean>('safetyChecklist.emergencyLighting'),
  smokeDetectorClearance: useField<boolean>('safetyChecklist.smokeDetectorClearance'),
  stageHeightLimit: useField<boolean>('safetyChecklist.stageHeightLimit'),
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
  fireExtinguisherClear: '滅火器前方不得堆放物品或設置展品（需淨空前方1公尺）',
  mechanicalRoomClear: '機房前方不得堆放物品或設置展品',
  acSwitchAccessible: '空調開關面板前方不得遮擋',
  corridorWidth: '走道淨寬不得小於1.6公尺',
  emergencyExitWidth: '安全門前方不得擋住或遮蔽，其淨寬不得小於1.4公尺',
  emergencyLighting: '不得遮擋或覆蓋緊急照明燈、出口指示燈',
  smokeDetectorClearance: '煙霧偵測器下方60公分不得放置任何物件',
  stageHeightLimit: '舞台高度不得超過60公分',
}

function getStepValidationMessages(data: VenueLayoutForm) {
  const messages: string[] = []

  if (!data.floorPlanFileId) {
    messages.push('請上傳平面圖。')
  }
  if (!data.elevationPlanFileId) {
    messages.push('請上傳立面圖。')
  }

  if (hasWarehouseOrLargeVenue.value) {
    const uncheckedSafetyItems = Object.values(data.safetyChecklist ?? {}).filter((checked) => !checked)
    if (uncheckedSafetyItems.length > 0) {
      messages.push('請完成所有場地配置圖面安全檢核項目。')
    }
  }

  if (!data.hasEntranceDisplay) {
    messages.push('請選擇是否設置入口意象。')
  }
  if (data.hasEntranceDisplay === 'yes') {
    if (!data.entranceDisplayFileId) {
      messages.push('請上傳入口意象設計圖。')
    }
    if (!data.securitySensorAware) {
      messages.push('請勾選入口意象設置不得影響安全感應設備運作。')
    }
  }

  if (!data.hasQueuingPlan) {
    messages.push('請選擇是否有排隊動線規劃。')
  }
  if (data.hasQueuingPlan === 'yes') {
    if (!data.queuingPlanFileId) {
      messages.push('請上傳動線規劃圖。')
    }
    if (!data.queuingAwayFromWarehouse5) {
      messages.push('請勾選動線規劃確認事項。')
    }
  }

  return [...new Set(messages)]
}

function showRequiredNotification(messages: string[]) {
  if (messages.length === 0) return
  notificationStore.add(
    'warning',
    '請完成必填項目後再前往下一步',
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

const { completionPercent } = useFormProgress(
  venueLayoutSchema,
  computed(() => values as Record<string, unknown>),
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
        <h1 class="text-2xl font-bold text-gray-900">場地配置圖面</h1>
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
      <FormSection title="場地配置圖面" description="請上傳平面圖及立面圖">
        <FormField label="平面圖" name="floorPlanFileId" required>
          <FileUpload
            v-model="floorPlanFileId.value.value"
            :application-id="applicationId"
            accept=".pdf,.jpg,.png"
            label="上傳平面圖"
            @preview="openPdfPreview"
            @download="downloadUploadedFile"
          />
        </FormField>

        <FormField label="立面圖" name="elevationPlanFileId" required>
          <FileUpload
            v-model="elevationPlanFileId.value.value"
            :application-id="applicationId"
            accept=".pdf,.jpg,.png"
            label="上傳立面圖"
            @preview="openPdfPreview"
            @download="downloadUploadedFile"
          />
        </FormField>
      </FormSection>

      <!-- 安全檢核項目 (conditional) -->
      <ConditionalField :visible="hasWarehouseOrLargeVenue">
        <FormSection
          title="安全檢核項目"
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

      <!-- 入口意象 -->
      <FormSection title="入口意象">
        <FormField label="是否設置入口意象" name="hasEntranceDisplay" required>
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
            <FormField label="入口意象設計圖" name="entranceDisplayFileId" required>
              <FileUpload
                v-model="entranceDisplayFileId.value.value"
                :application-id="applicationId"
                accept=".pdf,.jpg,.png"
                label="上傳入口意象設計圖"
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
                已知悉入口意象設置不得影響安全感應設備運作
                <span class="text-error">*</span>
              </span>
            </label>
          </div>
        </ConditionalField>
      </FormSection>

      <!-- 動線規劃 -->
      <FormSection title="動線規劃">
        <FormField label="是否有排隊動線規劃" name="hasQueuingPlan" required>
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
            <FormField label="動線規劃圖" name="queuingPlanFileId" required>
              <FileUpload
                v-model="queuingPlanFileId.value.value"
                :application-id="applicationId"
                accept=".pdf,.jpg,.png"
                label="上傳動線規劃圖"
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
                排隊動線已遠離五號倉庫出入口
                <span class="text-error">*</span>
              </span>
            </label>
          </div>
        </ConditionalField>
      </FormSection>

      <!-- 戶外市集 (conditional) -->
      <ConditionalField :visible="hasOutdoorVenue">
        <FormSection title="戶外市集" description="使用戶外場地時，請確認以下事項">
          <div class="space-y-4">
            <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
              <input
                type="checkbox"
                v-model="outdoorRainPlan.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">已備妥雨天備案</span>
            </label>

            <ConditionalField :visible="outdoorRainPlan.value.value">
              <div class="ml-7 space-y-4">
                <FormField label="雨天取消政策" name="outdoorMarket.rainCancellationPolicy">
                  <textarea
                    v-model="outdoorRainPolicy.value.value"
                    rows="2"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    placeholder="請說明雨天取消或異動的方案"
                  />
                </FormField>

                <FormField label="取消公告發佈位置" name="outdoorMarket.cancellationAnnouncementLocation">
                  <input
                    v-model="outdoorCancellationLocation.value.value"
                    type="text"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    placeholder="例如：官方網站、Facebook粉專"
                  />
                </FormField>
              </div>
            </ConditionalField>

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

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/basic-info`"
          class="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          上一步
        </NuxtLink>
        <button
          type="submit"
          class="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
        >
          下一步
        </button>
      </div>
    </form>
  </div>
</template>
