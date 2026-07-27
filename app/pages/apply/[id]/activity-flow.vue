<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { activityFlowSchema, type ActivityFlowForm } from '~~/shared/schemas'
import { calculateActivityFlowCompletionPercent } from '~~/shared/utils/activity-flow-progress'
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
    largeItemRouteExplained: false,
  }
}

function cleanActivityFlowPayload(data: ActivityFlowForm): ActivityFlowForm {
  return {
    flowFileId: data.flowFileId ?? '',
    hasLargeItems: data.hasLargeItems ?? '',
    largeItemRouteExplained: false,
  }
}

function getActivityFlowValidationMessages(data: ActivityFlowForm) {
  const messages: string[] = []

  if (!data.flowFileId) {
    messages.push('請上傳活動流程文件')
  }

  if (!data.hasLargeItems) {
    messages.push('請選擇是否有特殊機具進出需求')
  }

  return messages
}

function showActivityFlowRequiredNotification(messages: string[]) {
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

const liveStepperProgress = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${applicationId}`,
  () => ({}),
)

watch(
  () => ({
    flowFileId: values.flowFileId ?? '',
    hasLargeItems: values.hasLargeItems ?? '',
  }),
  (activityFlowData) => {
    liveStepperProgress.value = {
      ...liveStepperProgress.value,
      'activity-flow': activityFlowData,
    }
  },
  { immediate: true },
)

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

const completionPercent = computed(() =>
  calculateActivityFlowCompletionPercent(values),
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
        <h1 class="flex items-center gap-3 text-2xl font-bold text-gray-900">
          活動流程
          <span
            class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="completionPercent >= 100 ? 'bg-success/10 text-success' : 'bg-secondary-100 text-secondary-700'"
          >
            {{ completionPercent }}%
          </span>
        </h1>
        <p class="mt-1 text-sm text-gray-500">請上傳活動流程文件，並確認是否有特殊機具進出需求。</p>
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
      <FormSection
        title="活動流程文件"
        description="請提供包含進場、活動、撤場時程與主要動線的文件。"
        access-key="activity-flow.document"
        :collapsible="false"
      >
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
      </FormSection>

      <FormSection
        title="特殊機具進出需求"
        description="例如：堆高機、夾具車、鷗翼車等各特殊機具。"
        access-key="activity-flow.large-items"
        :collapsible="false"
        required
      >
        <FormField label="" name="hasLargeItems">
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
      </FormSection>

    </form>
  </div>
</template>
