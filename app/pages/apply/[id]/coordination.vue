<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const coordinationSchema = z.object({
  meetingDate: z.string().optional(),
  meetingTime: z.string().optional(),
  notes: z.string().optional(),
})

type CoordinationForm = z.infer<typeof coordinationSchema>

const { data: existing } = await useFetch(`/api/applications/${applicationId}/coordination`)

const validationSchema = toTypedSchema(coordinationSchema)

const { handleSubmit, values } = useForm<CoordinationForm>({
  validationSchema,
  initialValues: (existing.value as CoordinationForm) ?? {
    meetingDate: '',
    meetingTime: '',
    notes: '',
  },
})

// Fields
const meetingDate = useField<string>('meetingDate')
const meetingTime = useField<string>('meetingTime')
const notes = useField<string>('notes')

// Auto-save
async function saveFn(data: CoordinationForm) {
  await $fetch(`/api/applications/${applicationId}/coordination`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as CoordinationForm),
  saveFn,
})

const { completionPercent } = useFormProgress(
  coordinationSchema,
  computed(() => values as Record<string, unknown>),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/promotion`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">協調會時間</h1>
        <p class="mt-1 text-sm text-gray-500">安排場地使用協調會議時間</p>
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
      <FormSection title="協調會安排" :completion-percent="completionPercent">
        <div class="rounded-lg border border-blue-200 bg-blue-50 p-4 mb-4">
          <p class="text-sm text-blue-700">
            <LucideInfo class="inline h-4 w-4 mr-1" />
            協調會將由園區場務人員與申請單位共同參與，確認場地使用細節。
            請選擇您方便的時間，園區將另行確認最終會議時間。
          </p>
        </div>

        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField label="期望會議日期" name="meetingDate">
            <input
              v-model="meetingDate.value.value"
              type="date"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <FormField label="期望會議時間" name="meetingTime">
            <input
              v-model="meetingTime.value.value"
              type="time"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>
        </div>

        <FormField label="備註" name="notes" help-text="如有特殊需求或時間限制，請在此說明">
          <textarea
            v-model="notes.value.value"
            rows="4"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            placeholder="請輸入備註事項"
          />
        </FormField>
      </FormSection>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/outdoor`"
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
