<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { insuranceSchema, type InsuranceForm } from '~~/shared/schemas'
import { calculateInsuranceCompletionPercent } from '~~/shared/utils/insurance-progress'
import type { FileInfo } from '~/components/form/FileUpload.vue'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()

const { data: existing } = await useFetch(`/api/applications/${applicationId}/insurance`)

const validationSchema = toTypedSchema(insuranceSchema)

function normalizeInsuranceValues(input: unknown): InsuranceForm {
  const source = input as Partial<InsuranceForm> | null

  return {
    policyFileId: source?.policyFileId ?? '',
    confirmedAmountAndLocation: source?.confirmedAmountAndLocation === true,
  }
}

function cleanInsurancePayload(data: InsuranceForm): InsuranceForm {
  return {
    policyFileId: data.policyFileId ?? '',
    confirmedAmountAndLocation: data.confirmedAmountAndLocation === true,
  }
}

function getInsuranceValidationMessages(data: InsuranceForm) {
  const messages: string[] = []

  if (!data.policyFileId) {
    messages.push('請上傳保險單')
  }

  if (data.confirmedAmountAndLocation !== true) {
    messages.push('請勾選確認保險金額與地點')
  }

  return messages
}

function showInsuranceRequiredNotification(messages: string[]) {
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
  if (!errors || typeof errors !== 'object') return ['儲存失敗，請稍後再試']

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
      notificationStore.add('warning', '無法預覽', '僅支援 PDF 檔案預覽', 5000)
      return
    }

    if (!previewFile.url) {
      notificationStore.add('warning', '無法預覽', '找不到可預覽的檔案連結', 5000)
      return
    }

    window.open(previewFile.url, '_blank', 'noopener,noreferrer')
  } catch (error: any) {
    notificationStore.add('error', '無法預覽', error?.data?.message || '取得檔案資訊失敗', 5000)
  }
}

async function downloadUploadedFile(file: FileInfo) {
  try {
    const targetFile = await resolveFileInfo(file)
    const downloadUrl = targetFile.downloadUrl ?? targetFile.url

    if (!downloadUrl) {
      notificationStore.add('warning', '無法下載', '找不到可下載的檔案連結', 5000)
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
    notificationStore.add('error', '無法下載', error?.data?.message || '取得檔案資訊失敗', 5000)
  }
}

const { handleSubmit, values } = useForm<InsuranceForm>({
  validationSchema,
  initialValues: normalizeInsuranceValues(existing.value),
})

const policyFileId = useField<string>('policyFileId')
const confirmedAmountAndLocation = useField<boolean>('confirmedAmountAndLocation')

const insuranceProgressData = computed(() => ({
  policyFileId: values.policyFileId,
  confirmedAmountAndLocation: values.confirmedAmountAndLocation,
}))

const liveStepperProgress = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${applicationId}`,
  () => ({}),
)

watch(
  insuranceProgressData,
  (insuranceData) => {
    liveStepperProgress.value = {
      ...liveStepperProgress.value,
      insurance: insuranceData,
    }
  },
  { deep: true, immediate: true },
)

async function saveFn(data: InsuranceForm, validateStep = false) {
  await $fetch(`/api/applications/${applicationId}/insurance${validateStep ? '?validate=1' : ''}`, {
    method: 'PUT',
    body: cleanInsurancePayload(data),
  })
}

const { isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as InsuranceForm),
  saveFn,
})

const completionPercent = computed(() =>
  calculateInsuranceCompletionPercent(insuranceProgressData.value),
)

const insuranceRequirementItems = [
  '每一個人體傷責任：新臺幣 600 萬元。',
  '每一意外事故體傷責任：新臺幣 3,000 萬元。',
  '每一意外事故財物損失責任：新臺幣 300 萬元。',
  '保險期間最高賠償金額：新臺幣 6,600 萬元。',
  '保險單應載明活動名稱、期間與使用場地。',
  '投保期間需涵蓋進場、活動與撤場時間。',
  '保險地點需與申請使用場地相符。',
]

const onSubmit = handleSubmit(
  async (formValues) => {
    const messages = getInsuranceValidationMessages(formValues)
    if (messages.length > 0) {
      showInsuranceRequiredNotification(messages)
      return
    }

    try {
      await saveFn(formValues, true)
      await navigateTo(`/apply/${applicationId}/activity-flow`)
    } catch (error) {
      console.error('[insurance] submit failed:', error)
      showInsuranceRequiredNotification(getApiValidationMessages(error))
    }
  },
  ({ errors }) => {
    showInsuranceRequiredNotification(Object.values(errors).filter((message): message is string => Boolean(message)))
  },
)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="flex items-center gap-3 text-2xl font-bold text-gray-900">
          公共意外責任保險
          <span
            class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="completionPercent >= 100 ? 'bg-success/10 text-success' : 'bg-secondary-100 text-secondary-700'"
          >
            {{ completionPercent }}%
          </span>
        </h1>
        <p class="mt-1 text-sm text-gray-500">請上傳保險單，並確認保險金額與活動地點。</p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="isSaving" class="text-xs text-gray-400">儲存中...</span>
        <span v-else-if="lastSavedAt" class="text-xs text-gray-400">已自動儲存</span>
        <button
          type="button"
          class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
          :disabled="isSaving"
          @click="saveNow"
        >
          儲存
        </button>
      </div>
    </div>

    <form class="space-y-6" @submit.prevent="onSubmit">
      <FormSection title="上傳保險資料" access-key="insurance.policy">
        <FormField label="保險單" name="policyFileId" required>
          <FileUpload
            v-model="policyFileId.value.value"
            :application-id="applicationId"
            accept=".pdf,.jpg,.png"
            label="上傳保險單"
            @preview="openPdfPreview"
            @download="downloadUploadedFile"
          />
        </FormField>

        <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-4 transition-colors hover:bg-gray-50">
          <input
            v-model="confirmedAmountAndLocation.value.value"
            type="checkbox"
            class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
          />
          <div class="text-sm text-gray-700">
            <p class="font-medium">
              確認保險金額與活動地點
              <span class="text-error">*</span>
            </p>
            <p class="mt-1 text-gray-500">
              我已確認上傳的保險單符合最低保額，且保險地點與本次申請使用場地相符。
            </p>
          </div>
        </label>
      </FormSection>

      <FormSection title="保險需求說明">
        <p class="mb-4 text-sm leading-6 text-neutral-700">
          公共意外責任保險需符合以下基本保額，並涵蓋本次申請使用的活動場地。
        </p>
        <div class="-mt-1">
          <ol class="divide-y divide-neutral-100">
            <li
              v-for="(item, index) in insuranceRequirementItems"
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
