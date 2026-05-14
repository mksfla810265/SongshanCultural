<script setup lang="ts">
import { useForm, useFieldArray } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { personnelSchema, type PersonnelForm, type PersonnelEntry } from '~~/shared/schemas'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const { data: existing } = await useFetch(`/api/applications/${applicationId}/personnel`)

const validationSchema = toTypedSchema(personnelSchema)

const { handleSubmit, values } = useForm<PersonnelForm>({
  validationSchema,
  initialValues: (existing.value as PersonnelForm) ?? {
    personnel: [{ name: '', phone: '', responsibility: '' }],
  },
})

const { fields, push, remove } = useFieldArray<PersonnelEntry>('personnel')

function addRow() {
  push({ name: '', phone: '', responsibility: '' })
}

function removeRow(index: number) {
  if (fields.value.length > 1) {
    remove(index)
  }
}

// Auto-save
async function saveFn(data: PersonnelForm) {
  await $fetch(`/api/applications/${applicationId}/personnel`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as PersonnelForm),
  saveFn,
})

const { completionPercent } = useFormProgress(
  personnelSchema,
  computed(() => values as Record<string, unknown>),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/insurance`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">場地使用負責人員</h1>
        <p class="mt-1 text-sm text-gray-500">請填寫場地使用期間之負責人員資料</p>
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
      <!-- Instructions -->
      <FormSection title="注意事項">
        <div class="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 space-y-2">
          <p>
            <strong>場地使用負責人員</strong>為活動期間（含進場、活動、撤場）在場地現場之主要負責人，
            需負責以下事項：
          </p>
          <ul class="ml-4 list-disc space-y-1">
            <li>負責場地使用期間之安全管理</li>
            <li>作為園區與活動方之聯繫窗口</li>
            <li>確保場地使用規範之遵守</li>
            <li>緊急狀況時之現場處置與通報</li>
            <li>進撤場期間之人員與物品管理</li>
          </ul>
          <p class="text-blue-600">
            請確保至少一位負責人員在場地使用時段全程在場。
          </p>
        </div>
      </FormSection>

      <!-- Personnel Table -->
      <FormSection title="負責人員名單" :completion-percent="completionPercent">
        <div class="space-y-4">
          <!-- Table header -->
          <div class="hidden sm:grid sm:grid-cols-[1fr_1fr_1.5fr_auto] gap-3 text-sm font-medium text-gray-600 px-1">
            <span>姓名 <span class="text-error">*</span></span>
            <span>手機號碼 <span class="text-error">*</span></span>
            <span>負責事務 <span class="text-error">*</span></span>
            <span class="w-10"></span>
          </div>

          <!-- Rows -->
          <div
            v-for="(field, index) in fields"
            :key="field.key"
            class="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 p-3 sm:grid-cols-[1fr_1fr_1.5fr_auto] sm:border-0 sm:p-0"
          >
            <FormField :label="index === 0 ? '' : ''" :name="`personnel[${index}].name`">
              <input
                v-model="field.value.name"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="姓名"
              />
            </FormField>

            <FormField :label="''" :name="`personnel[${index}].phone`">
              <input
                v-model="field.value.phone"
                type="tel"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="手機號碼"
              />
            </FormField>

            <FormField :label="''" :name="`personnel[${index}].responsibility`">
              <input
                v-model="field.value.responsibility"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="負責事務（例如：現場總指揮、電力管理）"
              />
            </FormField>

            <div class="flex items-start">
              <button
                type="button"
                class="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-500 transition-colors disabled:opacity-30"
                :disabled="fields.length <= 1"
                @click="removeRow(index)"
              >
                <LucideTrash2 class="h-4 w-4" />
              </button>
            </div>
          </div>

          <!-- Add row button -->
          <button
            type="button"
            class="flex items-center gap-2 rounded-lg border border-dashed border-gray-300 px-4 py-2.5 text-sm text-gray-500 hover:border-teal-400 hover:text-teal-600 transition-colors w-full justify-center"
            @click="addRow"
          >
            <LucidePlus class="h-4 w-4" />
            新增人員
          </button>
        </div>
      </FormSection>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/venue-layout`"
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
