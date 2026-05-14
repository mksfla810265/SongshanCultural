<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { insuranceSchema, type InsuranceForm } from '~~/shared/schemas'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const { data: existing } = await useFetch(`/api/applications/${applicationId}/insurance`)

const validationSchema = toTypedSchema(insuranceSchema)

const { handleSubmit, values } = useForm<InsuranceForm>({
  validationSchema,
  initialValues: (existing.value as InsuranceForm) ?? {
    policyFileId: '',
    confirmedAmountAndLocation: false,
  },
})

const policyFileId = useField<string>('policyFileId')
const confirmedAmountAndLocation = useField<boolean>('confirmedAmountAndLocation')

// Auto-save
async function saveFn(data: InsuranceForm) {
  await $fetch(`/api/applications/${applicationId}/insurance`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as InsuranceForm),
  saveFn,
})

const { completionPercent } = useFormProgress(
  insuranceSchema,
  computed(() => values as Record<string, unknown>),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/activity-flow`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">公共意外責任保險單</h1>
        <p class="mt-1 text-sm text-gray-500">請上傳保險單正本電子檔</p>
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
      <!-- Insurance Requirements -->
      <FormSection title="保險要求說明">
        <div class="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 space-y-3">
          <p><strong>公共意外責任保險</strong>需符合以下規定：</p>
          <div class="overflow-x-auto">
            <table class="w-full text-left">
              <thead>
                <tr class="border-b border-blue-200">
                  <th class="pb-2 pr-4 font-medium">項目</th>
                  <th class="pb-2 font-medium">保險金額</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-blue-100">
                <tr>
                  <td class="py-2 pr-4">每一個人身體傷亡</td>
                  <td class="py-2">新台幣 600 萬元</td>
                </tr>
                <tr>
                  <td class="py-2 pr-4">每一意外事故傷亡</td>
                  <td class="py-2">新台幣 3,000 萬元</td>
                </tr>
                <tr>
                  <td class="py-2 pr-4">每一意外事故財物損失</td>
                  <td class="py-2">新台幣 300 萬元</td>
                </tr>
                <tr>
                  <td class="py-2 pr-4">保險期間最高賠償金額</td>
                  <td class="py-2">新台幣 6,600 萬元</td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul class="ml-4 list-disc space-y-1 text-blue-700">
            <li>保險期間須涵蓋進場至撤場完成之全部期間</li>
            <li>被保險人須為申請單位</li>
            <li>保險地點須包含松山文創園區申請使用之場地</li>
            <li>請於活動前 7 個工作日提供保險單正本電子檔</li>
          </ul>
        </div>
      </FormSection>

      <!-- Upload -->
      <FormSection title="上傳保險單" :completion-percent="completionPercent">
        <FormField label="保險單正本電子檔" name="policyFileId" required>
          <FileUpload
            v-model="policyFileId.value.value"
            :application-id="applicationId"
            accept=".pdf,.jpg,.png"
            label="上傳保險單正本電子檔"
          />
        </FormField>

        <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-4 transition-colors hover:bg-gray-50">
          <input
            type="checkbox"
            v-model="confirmedAmountAndLocation.value.value"
            class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
          />
          <div class="text-sm text-gray-700">
            <p class="font-medium">確認保險金額和保險地點</p>
            <p class="mt-1 text-gray-500">
              我已確認保險金額符合上述規定，且保險地點已包含松山文創園區本次申請使用之全部場地。
            </p>
          </div>
        </label>
      </FormSection>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/personnel`"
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
