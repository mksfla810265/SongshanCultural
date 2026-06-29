<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { insuranceSchema, type InsuranceForm } from '~~/shared/schemas'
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
    '請完成必填項目後再前往下一步',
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

const { completionPercent } = useFormProgress(
  insuranceSchema,
  computed(() => values as Record<string, unknown>),
)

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
        <h1 class="text-2xl font-bold text-gray-900">公共意外責任保險</h1>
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
      <FormSection title="保險需求說明">
        <div class="space-y-3 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
          <p>
            <strong>公共意外責任保險</strong>需符合以下基本保額，並涵蓋本次申請使用的活動場地。
          </p>
          <div class="overflow-x-auto">
            <table class="w-full text-left">
              <thead>
                <tr class="border-b border-blue-200">
                  <th class="pb-2 pr-4 font-medium">項目</th>
                  <th class="pb-2 font-medium">最低保險金額</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-blue-100">
                <tr>
                  <td class="py-2 pr-4">每一個人體傷責任</td>
                  <td class="py-2">新臺幣 600 萬元</td>
                </tr>
                <tr>
                  <td class="py-2 pr-4">每一意外事故體傷責任</td>
                  <td class="py-2">新臺幣 3,000 萬元</td>
                </tr>
                <tr>
                  <td class="py-2 pr-4">每一意外事故財物損失責任</td>
                  <td class="py-2">新臺幣 300 萬元</td>
                </tr>
                <tr>
                  <td class="py-2 pr-4">保險期間最高賠償金額</td>
                  <td class="py-2">新臺幣 6,600 萬元</td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul class="ml-4 list-disc space-y-1 text-blue-700">
            <li>保險單應載明活動名稱、期間與使用場地。</li>
            <li>投保期間需涵蓋進場、活動與撤場時間。</li>
            <li>保險地點需與申請使用場地相符。</li>
          </ul>
        </div>
      </FormSection>

      <FormSection title="上傳保險資料" :completion-percent="completionPercent">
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

      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/personnel`"
          class="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
        >
          上一步
        </NuxtLink>
        <button
          type="submit"
          class="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800"
        >
          下一步
        </button>
      </div>
    </form>
  </div>
</template>
