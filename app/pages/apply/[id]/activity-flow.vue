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
    needsNightEntry: '',
    nightEntryACAware: false,
  },
})

const flowFileId = useField<string>('flowFileId')
const hasLargeItems = useField<string>('hasLargeItems')
const largeItemRouteExplained = useField<boolean>('largeItemRouteExplained')
const needsNightEntry = useField<string>('needsNightEntry')
const nightEntryACAware = useField<boolean>('nightEntryACAware')

// Auto-save
async function saveFn(data: ActivityFlowForm) {
  await $fetch(`/api/applications/${applicationId}/activity-flow`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as ActivityFlowForm),
  saveFn,
})

const { completionPercent } = useFormProgress(
  activityFlowSchema,
  computed(() => values as Record<string, unknown>),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/electricity`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">活動和施工流程</h1>
        <p class="mt-1 text-sm text-gray-500">請上傳活動及施工流程相關文件</p>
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
      <!-- Flow File Upload -->
      <FormSection title="活動/施工流程檔案" :completion-percent="completionPercent">
        <FormField label="活動和施工流程檔案" name="flowFileId" required>
          <FileUpload
            v-model="flowFileId.value.value"
            :application-id="applicationId"
            accept=".pdf,.xlsx,.xls,.doc,.docx"
            label="上傳活動和施工流程檔案"
          />
        </FormField>
        <p class="text-xs text-gray-500">
          請上傳包含進場施工、活動期間、撤場等完整時程安排的檔案。
        </p>
      </FormSection>

      <!-- 大型物件進場 -->
      <FormSection title="大型物件進場">
        <FormField label="是否有大型物件進場" name="hasLargeItems" required>
          <div class="flex gap-4">
            <label class="flex items-center gap-2">
              <input
                type="radio"
                v-model="hasLargeItems.value.value"
                value="yes"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">是</span>
            </label>
            <label class="flex items-center gap-2">
              <input
                type="radio"
                v-model="hasLargeItems.value.value"
                value="no"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">否</span>
            </label>
          </div>
        </FormField>

        <ConditionalField :visible="hasLargeItems.value.value === 'yes'">
          <div class="space-y-3">
            <div class="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 space-y-2">
              <p><strong>大型物件進場注意事項：</strong></p>
              <ul class="ml-4 list-disc space-y-1">
                <li>大型物件進場須提前與園區確認進場路線</li>
                <li>需注意場地入口尺寸限制（寬度、高度）</li>
                <li>大型吊掛作業須另行申請核准</li>
                <li>進場路線不得損壞園區地面及設施</li>
              </ul>
            </div>

            <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
              <input
                type="checkbox"
                v-model="largeItemRouteExplained.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">
                已了解大型物件進場路線規範，並將於進場前與園區確認路線
              </span>
            </label>
          </div>
        </ConditionalField>
      </FormSection>

      <!-- 夜間進場 -->
      <FormSection title="夜間進場">
        <FormField label="是否需要夜間進場" name="needsNightEntry" required>
          <div class="flex gap-4">
            <label class="flex items-center gap-2">
              <input
                type="radio"
                v-model="needsNightEntry.value.value"
                value="yes"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">是</span>
            </label>
            <label class="flex items-center gap-2">
              <input
                type="radio"
                v-model="needsNightEntry.value.value"
                value="no"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">否</span>
            </label>
          </div>
        </FormField>

        <ConditionalField :visible="needsNightEntry.value.value === 'yes'">
          <div class="space-y-3">
            <div class="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 space-y-2">
              <p><strong>夜間進場注意事項：</strong></p>
              <ul class="ml-4 list-disc space-y-1">
                <li>夜間進場時間為 20:00 至翌日 06:00</li>
                <li>夜間進場期間空調系統將關閉，請自行評估作業環境</li>
                <li>夜間進場需額外申請，並可能產生額外費用</li>
                <li>需安排專人負責夜間安全管理</li>
              </ul>
            </div>

            <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
              <input
                type="checkbox"
                v-model="nightEntryACAware.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">
                已知悉夜間進場期間空調系統將關閉
              </span>
            </label>
          </div>
        </ConditionalField>
      </FormSection>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/insurance`"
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
