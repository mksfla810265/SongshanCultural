<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { basicInfoSchema, type BasicInfoForm } from '~~/shared/schemas'
import { VENUES } from '~~/shared/constants/venues'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const { data: existing } = await useFetch(`/api/applications/${applicationId}/basic-info`)

function toDatetimeLocal(v: unknown): string {
  if (!v || typeof v !== 'string') return ''
  // Already in YYYY-MM-DDTHH:mm form
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return v
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const normalizedExisting = existing.value
  ? {
      ...(existing.value as BasicInfoForm),
      moveInDate: toDatetimeLocal((existing.value as BasicInfoForm).moveInDate),
      moveOutDate: toDatetimeLocal((existing.value as BasicInfoForm).moveOutDate),
      activityStartDate: toDatetimeLocal((existing.value as BasicInfoForm).activityStartDate),
      activityEndDate: toDatetimeLocal((existing.value as BasicInfoForm).activityEndDate),
    }
  : null

const validationSchema = toTypedSchema(basicInfoSchema)

const { handleSubmit, values, setValues } = useForm<BasicInfoForm>({
  validationSchema,
  initialValues: normalizedExisting ?? {
    organizationName: '',
    activityName: '',
    venueIds: [],
    moveInDate: '',
    moveOutDate: '',
    activityStartDate: '',
    activityEndDate: '',
    primaryContact: { name: '', phone: '', lineId: '' },
    secondaryContact: { name: '', phone: '' },
    activityType: '',
    admissionType: '',
    activityDescription: '',
    unifiedBusinessNumber: '',
  },
})

// Register all fields
const organizationName = useField<string>('organizationName')
const activityName = useField<string>('activityName')
const venueIds = useField<string[]>('venueIds')
const moveInDate = useField<string>('moveInDate')
const moveOutDate = useField<string>('moveOutDate')
const activityStartDate = useField<string>('activityStartDate')
const activityEndDate = useField<string>('activityEndDate')
const primaryContactName = useField<string>('primaryContact.name')
const primaryContactPhone = useField<string>('primaryContact.phone')
const primaryContactLineId = useField<string>('primaryContact.lineId')
const secondaryContactName = useField<string>('secondaryContact.name')
const secondaryContactPhone = useField<string>('secondaryContact.phone')
const activityType = useField<string>('activityType')
const admissionType = useField<string>('admissionType')
const activityDescription = useField<string>('activityDescription')
const unifiedBusinessNumber = useField<string>('unifiedBusinessNumber')

function onUnifiedBusinessNumberInput() {
  const currentValue = unifiedBusinessNumber.value.value ?? ''
  unifiedBusinessNumber.value.value = currentValue.replace(/\D/g, '').slice(0, 8)
}

// Auto-save
async function saveFn(data: BasicInfoForm) {
  await $fetch(`/api/applications/${applicationId}/basic-info`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as BasicInfoForm),
  saveFn,
})

// Form progress
const { completionPercent, isComplete } = useFormProgress(
  basicInfoSchema,
  computed(() => values as Record<string, unknown>),
)

// Venue toggle
function toggleVenue(venueId: string) {
  const current = venueIds.value.value ?? []
  if (current.includes(venueId)) {
    venueIds.value.value = current.filter((id: string) => id !== venueId)
  } else {
    venueIds.value.value = [...current, venueId]
  }
}

// Activity types and admission types
const activityTypes = ['展覽', '演唱會', '市集', '講座', '記者會', '其他']
const admissionTypes = ['免費入場', '售票入場', '受邀入場', '其他']

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/venue-layout`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">申請單位基本資料</h1>
        <p class="mt-1 text-sm text-gray-500">請填寫活動基本資訊</p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="isSaving" class="text-xs text-gray-400">儲存中...</span>
        <span v-else-if="lastSavedAt" class="text-xs text-gray-400">
          已自動儲存
        </span>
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
      <!-- 申請單位資訊 -->
      <FormSection title="申請單位資訊" :completion-percent="completionPercent">
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField label="申請單位" name="organizationName" required>
            <input
              id="organizationName"
              v-model="organizationName.value.value"
              type="text"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="請輸入申請單位名稱"
            />
          </FormField>

          <FormField label="統一編號" name="unifiedBusinessNumber" help-text="8碼數字">
            <input
              id="unifiedBusinessNumber"
              v-model="unifiedBusinessNumber.value.value"
              type="text"
              inputmode="numeric"
              maxlength="8"
              pattern="\d{8}"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="請輸入統一編號"
              @input="onUnifiedBusinessNumberInput"
            />
          </FormField>
        </div>

        <FormField label="活動名稱" name="activityName" required>
          <input
            id="activityName"
            v-model="activityName.value.value"
            type="text"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            placeholder="請輸入活動名稱"
          />
        </FormField>
      </FormSection>

      <!-- 使用場地 -->
      <FormSection title="使用場地" description="請選擇欲使用之場地（可複選）">
        <FormField label="使用場地" name="venueIds" required>
          <div class="space-y-4">
            <div>
              <h4 class="mb-2 text-sm font-medium text-gray-600">室內場地</h4>
              <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <label
                  v-for="venue in VENUES.filter(v => v.category === 'indoor')"
                  :key="venue.id"
                  class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
                  :class="venueIds.value.value?.includes(venue.id)
                    ? 'border-teal-500 bg-teal-50 text-teal-700'
                    : 'border-gray-200 hover:border-gray-300'"
                >
                  <input
                    type="checkbox"
                    :value="venue.id"
                    :checked="venueIds.value.value?.includes(venue.id)"
                    class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                    @change="toggleVenue(venue.id)"
                  />
                  {{ venue.name }}
                </label>
              </div>
            </div>
            <div>
              <h4 class="mb-2 text-sm font-medium text-gray-600">戶外場地</h4>
              <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <label
                  v-for="venue in VENUES.filter(v => v.category === 'outdoor')"
                  :key="venue.id"
                  class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
                  :class="venueIds.value.value?.includes(venue.id)
                    ? 'border-teal-500 bg-teal-50 text-teal-700'
                    : 'border-gray-200 hover:border-gray-300'"
                >
                  <input
                    type="checkbox"
                    :value="venue.id"
                    :checked="venueIds.value.value?.includes(venue.id)"
                    class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                    @change="toggleVenue(venue.id)"
                  />
                  {{ venue.name }}
                </label>
              </div>
            </div>
          </div>
        </FormField>
      </FormSection>

      <!-- 活動時間 -->
      <FormSection title="活動時間">
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField label="活動進場時間" name="moveInDate" required>
            <input
              id="moveInDate"
              v-model="moveInDate.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <FormField label="活動撤場時間" name="moveOutDate" required>
            <input
              id="moveOutDate"
              v-model="moveOutDate.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <FormField label="活動開始時間" name="activityStartDate" required>
            <input
              id="activityStartDate"
              v-model="activityStartDate.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <FormField label="活動結束時間" name="activityEndDate" required>
            <input
              id="activityEndDate"
              v-model="activityEndDate.value.value"
              type="datetime-local"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>
        </div>
      </FormSection>

      <!-- 聯絡窗口 -->
      <FormSection title="聯絡窗口">
        <div class="space-y-5">
          <h4 class="text-sm font-medium text-gray-700">主要聯絡窗口</h4>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="姓名" name="primaryContact.name" required>
              <input
                v-model="primaryContactName.value.value"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入姓名"
              />
            </FormField>

            <FormField label="聯絡電話" name="primaryContact.phone" required>
              <input
                v-model="primaryContactPhone.value.value"
                type="tel"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入聯絡電話"
              />
            </FormField>

            <FormField label="Line ID" name="primaryContact.lineId">
              <input
                v-model="primaryContactLineId.value.value"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入 Line ID"
              />
            </FormField>
          </div>

          <h4 class="text-sm font-medium text-gray-700">次要聯絡窗口</h4>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="姓名" name="secondaryContact.name">
              <input
                v-model="secondaryContactName.value.value"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入姓名"
              />
            </FormField>

            <FormField label="聯絡電話" name="secondaryContact.phone">
              <input
                v-model="secondaryContactPhone.value.value"
                type="tel"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入聯絡電話"
              />
            </FormField>
          </div>
        </div>
      </FormSection>

      <!-- 活動資訊 -->
      <FormSection title="活動資訊">
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField label="活動類型" name="activityType" required>
            <select
              v-model="activityType.value.value"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            >
              <option value="" disabled>請選擇活動類型</option>
              <option v-for="t in activityTypes" :key="t" :value="t">{{ t }}</option>
            </select>
          </FormField>

          <FormField label="入場方式" name="admissionType" required>
            <select
              v-model="admissionType.value.value"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            >
              <option value="" disabled>請選擇入場方式</option>
              <option v-for="t in admissionTypes" :key="t" :value="t">{{ t }}</option>
            </select>
          </FormField>
        </div>

        <FormField label="活動說明簡報" name="activityDescription" required>
          <textarea
            v-model="activityDescription.value.value"
            rows="4"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            placeholder="請簡述活動內容、目的與預期參加人數等"
          />
        </FormField>
      </FormSection>

      <!-- Navigation -->
      <div class="flex items-center justify-end gap-3 border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/rules`"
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
