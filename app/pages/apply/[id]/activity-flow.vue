<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { activityFlowSchema, type ActivityFlowForm } from '~~/shared/schemas'
import type { FileInfo } from '~/components/form/FileUpload.vue'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()

const { data: existing } = await useFetch(`/api/applications/${applicationId}/activity-flow`)

const validationSchema = toTypedSchema(activityFlowSchema)

function normalizeActivityFlowValues(input: unknown): ActivityFlowForm {
  const source = input as Partial<ActivityFlowForm> | null

  return {
    flowFileId: source?.flowFileId ?? '',
    hasLargeItems: ['yes', 'no'].includes(source?.hasLargeItems ?? '') ? source?.hasLargeItems ?? '' : '',
    largeItemRouteExplained: source?.largeItemRouteExplained === true,
  }
}

function cleanActivityFlowPayload(data: ActivityFlowForm): ActivityFlowForm {
  return {
    flowFileId: data.flowFileId ?? '',
    hasLargeItems: data.hasLargeItems ?? '',
    largeItemRouteExplained: data.largeItemRouteExplained === true,
  }
}

function getActivityFlowValidationMessages(data: ActivityFlowForm) {
  const messages: string[] = []

  if (!data.flowFileId) {
    messages.push('請上傳活動流程文件')
  }

  if (!data.hasLargeItems) {
    messages.push('請選擇是否有大型物品或特殊搬運')
  }

  if (data.hasLargeItems === 'yes' && data.largeItemRouteExplained !== true) {
    messages.push('請勾選大型物品或特殊搬運確認事項')
  }

  return messages
}

function showActivityFlowRequiredNotification(messages: string[]) {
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

async function openFilePreview(file: FileInfo) {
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

const { handleSubmit, values } = useForm<ActivityFlowForm>({
  validationSchema,
  initialValues: normalizeActivityFlowValues(existing.value),
})

const flowFileId = useField<string>('flowFileId')
const hasLargeItems = useField<string>('hasLargeItems')
const largeItemRouteExplained = useField<boolean>('largeItemRouteExplained')

async function saveFn(data: ActivityFlowForm, validateStep = false) {
  await $fetch(`/api/applications/${applicationId}/activity-flow${validateStep ? '?validate=1' : ''}`, {
    method: 'PUT',
    body: cleanActivityFlowPayload(data),
  })
}

const { isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as ActivityFlowForm),
  saveFn,
})

const { completionPercent } = useFormProgress(
  activityFlowSchema,
  computed(() => values as Record<string, unknown>),
)

const onSubmit = handleSubmit(
  async (formValues) => {
    const messages = getActivityFlowValidationMessages(formValues)
    if (messages.length > 0) {
      showActivityFlowRequiredNotification(messages)
      return
    }

    try {
      await saveFn(formValues, true)
      await navigateTo(`/apply/${applicationId}/electricity`)
    } catch (error) {
      console.error('[activity-flow] submit failed:', error)
      showActivityFlowRequiredNotification(getApiValidationMessages(error))
    }
  },
  ({ errors }) => {
    showActivityFlowRequiredNotification(Object.values(errors).filter((message): message is string => Boolean(message)))
  },
)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">活動流程</h1>
        <p class="mt-1 text-sm text-gray-500">請上傳活動流程文件，並確認是否有大型物品或特殊搬運。</p>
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
      <FormSection title="活動流程文件" :completion-percent="completionPercent">
        <FormField label="活動流程文件" name="flowFileId" required>
          <FileUpload
            v-model="flowFileId.value.value"
            :application-id="applicationId"
            accept=".pdf,.xlsx,.xls,.doc,.docx"
            label="上傳活動流程文件"
            @preview="openFilePreview"
            @download="downloadUploadedFile"
          />
        </FormField>
        <p class="text-xs text-gray-500">
          請提供包含進場、活動、撤場時程與主要動線的文件。
        </p>
      </FormSection>

      <FormSection title="大型物品或特殊搬運">
        <FormField label="是否有大型物品或特殊搬運" name="hasLargeItems" required>
          <div class="flex gap-4">
            <label class="flex items-center gap-2">
              <input
                v-model="hasLargeItems.value.value"
                type="radio"
                value="yes"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">是</span>
            </label>
            <label class="flex items-center gap-2">
              <input
                v-model="hasLargeItems.value.value"
                type="radio"
                value="no"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">否</span>
            </label>
          </div>
        </FormField>

        <ConditionalField :visible="hasLargeItems.value.value === 'yes'">
          <div class="space-y-3">
            <div class="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              <p><strong>大型物品或特殊搬運注意事項：</strong></p>
              <ul class="ml-4 list-disc space-y-1">
                <li>請確認搬運路線、出入口、電梯或坡道等路徑可通行。</li>
                <li>不得阻塞消防通道、逃生出口或公共動線。</li>
                <li>若需使用特殊設備或施工，請於活動流程文件中說明。</li>
                <li>搬運期間需自行安排人員引導與安全維護。</li>
              </ul>
            </div>

            <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
              <input
                v-model="largeItemRouteExplained.value.value"
                type="checkbox"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">
                我已於活動流程文件中說明大型物品或特殊搬運的路線與安全措施
                <span class="text-error">*</span>
              </span>
            </label>
          </div>
        </ConditionalField>
      </FormSection>

      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/insurance`"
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
