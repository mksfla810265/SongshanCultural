<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { outdoorSchema, type OutdoorForm } from '#shared/schemas'
import { calculateOutdoorCompletionPercent } from '#shared/utils/outdoor-progress'
import type { FileInfo } from '~/components/form/FileUpload.vue'
import { resolveFileInfo } from '~/utils/fileInfo'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()

const { data: existing } = await useFetch(`/api/applications/${applicationId}/outdoor`)

const validationSchema = toTypedSchema(outdoorSchema)
const existingValues = (existing.value as Partial<OutdoorForm> | null) ?? {}

const { handleSubmit, values } = useForm<OutdoorForm>({
  validationSchema,
  initialValues: {
    hasOutdoorInstallations: existingValues.hasOutdoorInstallations ?? '',
    outdoorDescriptionFileId: existingValues.outdoorDescriptionFileId ?? '',
    outdoorCanvasIsBreathable: existingValues.outdoorCanvasIsBreathable ?? false,
    hasOutdoorTent: existingValues.hasOutdoorTent ?? '',
    tentPermitScreenshotFileId: existingValues.tentPermitScreenshotFileId ?? '',
    tentPermitDocumentFileId: existingValues.tentPermitDocumentFileId ?? '',
    heightOver2m: existingValues.heightOver2m ?? '',
    structuralSafetyCertFileId: existingValues.structuralSafetyCertFileId ?? '',
    typhoonCooperation: existingValues.typhoonCooperation ?? false,
  },
})

// Fields
const hasOutdoorInstallations = useField<string>('hasOutdoorInstallations')
const outdoorCanvasIsBreathable = useField<boolean>('outdoorCanvasIsBreathable')
const hasOutdoorTent = useField<string>('hasOutdoorTent')
const heightOver2m = useField<string>('heightOver2m')
const typhoonCooperation = useField<boolean>('typhoonCooperation')

// File uploads
const outdoorDescriptionFileId = useField<string>('outdoorDescriptionFileId')
const tentPermitScreenshotFileId = useField<string>('tentPermitScreenshotFileId')
const tentPermitDocumentFileId = useField<string>('tentPermitDocumentFileId')
const structuralSafetyCertFileId = useField<string>('structuralSafetyCertFileId')

const outdoorProgressData = computed(() => ({
  hasOutdoorInstallations: values.hasOutdoorInstallations,
  outdoorDescriptionFileId: values.outdoorDescriptionFileId,
  hasOutdoorTent: values.hasOutdoorTent,
  heightOver2m: values.heightOver2m,
  structuralSafetyCertFileId: values.structuralSafetyCertFileId,
  typhoonCooperation: values.typhoonCooperation,
}))

const liveStepperProgress = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${applicationId}`,
  () => ({}),
)

watch(
  outdoorProgressData,
  (outdoorData) => {
    liveStepperProgress.value = {
      ...liveStepperProgress.value,
      outdoor: outdoorData,
    }
  },
  { deep: true, immediate: true },
)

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
async function saveFn(data: OutdoorForm) {
  await $fetch(`/api/applications/${applicationId}/outdoor`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as OutdoorForm),
  saveFn,
})

const completionPercent = computed(() =>
  calculateOutdoorCompletionPercent(outdoorProgressData.value),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/inspection`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="flex items-center gap-3 text-2xl font-bold text-gray-900">
          戶外裝置
          <span
            class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="completionPercent >= 100 ? 'bg-success/10 text-success' : 'bg-secondary-100 text-secondary-700'"
          >
            {{ completionPercent }}%
          </span>
        </h1>
        <p class="mt-1 text-sm text-gray-500">戶外場地裝置規劃與安全確認</p>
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
      <!-- 是否有戶外裝置 -->
      <FormSection title="戶外裝置" access-key="outdoor.installations">
        <FormField label="是否有戶外裝置" name="hasOutdoorInstallations" required help-text="如帳篷、意象裝置、裝飾透風帆布、氣偶、舞臺、售票亭等">
          <div class="flex items-center gap-6">
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="hasOutdoorInstallations.value.value"
                type="radio"
                value="yes"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">是</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="hasOutdoorInstallations.value.value"
                type="radio"
                value="no"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">否</span>
            </label>
          </div>
        </FormField>

        <ConditionalField :visible="hasOutdoorInstallations.value.value === 'yes'">
          <div class="space-y-5 mt-4">
            <FormField label="戶外裝置意象說明" name="outdoorDescriptionFileId" required>
              <FileUpload
                v-model="outdoorDescriptionFileId.value.value"
                accept=".pdf,.jpg,.png,.doc,.docx"
                :max-size="10 * 1024 * 1024"
                @preview="openPdfPreview"
                @download="downloadUploadedFile"
              />
            </FormField>

            <FormField label="帆布材質確認" name="outdoorCanvasIsBreathable">
              <label class="flex items-start gap-3 cursor-pointer">
                <input
                  v-model="outdoorCanvasIsBreathable.value.value"
                  type="checkbox"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">
                  確認戶外帆布為透風帆布
                </span>
              </label>
            </FormField>
          </div>
        </ConditionalField>
      </FormSection>

      <!-- 戶外帳篷 -->
      <FormSection title="戶外帳篷" access-key="outdoor.tent">
        <FormField label="是否於戶外搭設帳篷" name="hasOutdoorTent" required>
          <div class="flex items-center gap-6">
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="hasOutdoorTent.value.value"
                type="radio"
                value="yes"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">是</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="hasOutdoorTent.value.value"
                type="radio"
                value="no"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">否</span>
            </label>
          </div>
        </FormField>

        <ConditionalField :visible="hasOutdoorTent.value.value === 'yes'">
          <div class="space-y-5 mt-4">
            <div class="rounded-lg border border-blue-200 bg-blue-50 p-4">
              <h4 class="mb-2 text-sm font-semibold text-blue-800">臨時展演場所申請須知</h4>
              <p class="text-xs text-blue-700 mb-2">
                搭設帳篷需依法申請臨時展演場所許可，請至台北市政府建管處辦理。
              </p>
              <a
                href="https://dba.gov.taipei"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
              >
                <LucideExternalLink class="h-3 w-3" />
                台北市建管處網站
              </a>
            </div>

            <FormField label="臨時展演場所申請截圖" name="tentPermitScreenshotFileId">
              <FileUpload
                v-model="tentPermitScreenshotFileId.value.value"
                accept=".jpg,.png,.pdf"
                :max-size="5 * 1024 * 1024"
                @preview="openPdfPreview"
                @download="downloadUploadedFile"
              />
            </FormField>

            <FormField label="臨時展演場所許可文件" name="tentPermitDocumentFileId">
              <FileUpload
                v-model="tentPermitDocumentFileId.value.value"
                accept=".pdf,.jpg,.png"
                :max-size="10 * 1024 * 1024"
                @preview="openPdfPreview"
                @download="downloadUploadedFile"
              />
            </FormField>
          </div>
        </ConditionalField>
      </FormSection>

      <!-- 裝置高度 -->
      <FormSection title="裝置高度" access-key="outdoor.height">
        <FormField label="戶外裝置高度是否超過2公尺" name="heightOver2m" required>
          <div class="flex items-center gap-6">
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="heightOver2m.value.value"
                type="radio"
                value="yes"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">是</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="heightOver2m.value.value"
                type="radio"
                value="no"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">否</span>
            </label>
          </div>
        </FormField>

        <ConditionalField :visible="heightOver2m.value.value === 'yes'">
          <div class="mt-4">
            <FormField label="結構安全證明文件" name="structuralSafetyCertFileId" required>
              <FileUpload
                v-model="structuralSafetyCertFileId.value.value"
                accept=".pdf,.jpg,.png"
                :max-size="10 * 1024 * 1024"
                @preview="openPdfPreview"
                @download="downloadUploadedFile"
              />
              <p class="mt-1 text-xs text-gray-500">
                高度超過2公尺之戶外裝置需提供結構安全證明
              </p>
            </FormField>
          </div>
        </ConditionalField>
      </FormSection>

      <!-- 颱風配合 -->
      <FormSection title="颱風應變" access-key="outdoor.typhoon">
        <FormField label="颱風配合確認" name="typhoonCooperation" required>
          <label class="flex items-start gap-3 cursor-pointer">
            <input
              v-model="typhoonCooperation.value.value"
              type="checkbox"
              class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <span class="text-sm text-gray-700">
              確認如遇颱風警報，將配合園區要求進行戶外裝置加固或撤離作業
            </span>
          </label>
        </FormField>
      </FormSection>
    </form>
  </div>
</template>
