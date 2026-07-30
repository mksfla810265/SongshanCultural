<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const faqSchema = z.object({
  specialRequests: z.string().optional(),
  systemFeedback: z.string().optional(),
})

type FaqForm = z.infer<typeof faqSchema>

const { data: existing } = await useFetch(`/api/applications/${applicationId}/faq`)

const validationSchema = toTypedSchema(faqSchema)

const { handleSubmit, values } = useForm<FaqForm>({
  validationSchema,
  initialValues: (existing.value as FaqForm) ?? {
    specialRequests: '',
    systemFeedback: '',
  },
})

const specialRequests = useField<string>('specialRequests')
const systemFeedback = useField<string>('systemFeedback')

// Auto-save
async function saveFn(data: FaqForm) {
  await $fetch(`/api/applications/${applicationId}/faq`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as FaqForm),
  saveFn,
})

// Submit application
const isSubmitting = ref(false)
const showSubmitConfirm = ref(false)

async function submitApplication() {
  isSubmitting.value = true
  try {
    await saveFn(values as FaqForm)
    await $fetch(`/api/applications/${applicationId}/submit`, { method: 'POST' })
    navigateTo(`/apply/${applicationId}/preview`)
  } catch (e) {
    console.error('Submit failed:', e)
  } finally {
    isSubmitting.value = false
    showSubmitConfirm.value = false
  }
}

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/preview`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">疑問與建議</h1>
        <p class="mt-1 text-sm text-gray-500">提出疑問或建議</p>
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
      <FormSection title="其他疑問或特殊需求" access-key="faq.special-requests">
        <FormField label="其他疑問或特殊需求" name="specialRequests" help-text="如有場地使用上的特殊需求或疑問，請在此說明">
          <textarea
            v-model="specialRequests.value.value"
            rows="6"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            placeholder="請輸入您的疑問或特殊需求"
          />
        </FormField>
      </FormSection>

      <FormSection title="系統建議" access-key="faq.system-feedback">
        <FormField label="對此系統的建議" name="systemFeedback" help-text="您的意見有助於我們改善系統使用體驗">
          <textarea
            v-model="systemFeedback.value.value"
            rows="4"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            placeholder="請輸入您對系統的建議"
          />
        </FormField>
      </FormSection>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/inspection`"
          class="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          上一步
        </NuxtLink>
        <button
          type="submit"
          class="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
        >
          前往預覽
        </button>
      </div>
    </form>
  </div>
</template>
