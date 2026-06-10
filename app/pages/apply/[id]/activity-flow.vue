<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { activityFlowSchema, type ActivityFlowForm } from '~~/shared/schemas'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const { data: existing } = await useFetch(`/api/applications/${applicationId}/activity-flow`)

const validationSchema = toTypedSchema(activityFlowSchema)

const { handleSubmit, values } = useForm<ActivityFlowForm>({
  validationSchema,
  initialValues: (existing.value as ActivityFlowForm) ?? {
    flowFileId: '',
    hasLargeItems: '',
    largeItemRouteExplained: false,
  },
})

const flowFileId = useField<string>('flowFileId')
const hasLargeItems = useField<string>('hasLargeItems')
const largeItemRouteExplained = useField<boolean>('largeItemRouteExplained')

async function saveFn(data: ActivityFlowForm) {
  await $fetch(`/api/applications/${applicationId}/activity-flow`, {
    method: 'PUT',
    body: data,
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

const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/electricity`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">活動流程</h1>
        <p class="mt-1 text-sm text-gray-500">請上傳活動流程及搬運動線相關資料</p>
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
      <FormSection title="活動流程與搬運流程文件" :completion-percent="completionPercent">
        <FormField label="活動流程與搬運流程文件" name="flowFileId" required>
          <FileUpload
            v-model="flowFileId.value.value"
            :application-id="applicationId"
            accept=".pdf,.xlsx,.xls,.doc,.docx"
            label="上傳活動流程與搬運流程文件"
          />
        </FormField>
        <p class="text-xs text-gray-500">
          請提供活動時程、進撤場流程、搬運動線或相關說明文件。
        </p>
      </FormSection>

      <FormSection title="大型物品或特殊搬運">
        <FormField label="是否有大型物品或特殊搬運需求" name="hasLargeItems" required>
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
              <p><strong>大型物品搬運注意事項：</strong></p>
              <ul class="ml-4 list-disc space-y-1">
                <li>請確認搬運路線、入口尺寸、電梯限制及現場動線。</li>
                <li>搬運過程不得阻塞主要出入口、逃生動線或公共區域。</li>
                <li>如需使用特殊設備或人力，請於流程文件中補充說明。</li>
                <li>搬運期間如造成設施損壞，需依園區規定處理。</li>
              </ul>
            </div>

            <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
              <input
                v-model="largeItemRouteExplained.value.value"
                type="checkbox"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">
                已於文件中說明大型物品或特殊搬運路線與作業方式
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
