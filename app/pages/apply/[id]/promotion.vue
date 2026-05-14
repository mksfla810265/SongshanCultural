<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { promotionSchema, type PromotionForm } from '~~/shared/schemas'
import type { FileInfo } from '~/components/form/FileUpload.vue'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const { data: existing } = await useFetch(`/api/applications/${applicationId}/promotion`)
const { data: basicInfo } = await useFetch(`/api/applications/${applicationId}/basic-info`)

const validationSchema = toTypedSchema(promotionSchema)

const { handleSubmit, values } = useForm<PromotionForm>({
  validationSchema,
  initialValues: (existing.value as PromotionForm) ?? {
    activityName: '',
    activitySummary: '',
    activityFullDescription: '',
    activityDateDisplay: '',
    activityTimeDisplay: '',
    activityLocationDisplay: '',
    ticketInfo: '',
    specialNotes: '',
    customerServicePhone: '',
    customerServiceHours: '',
    relatedWebsites: '',
    listThumbnailFileId: '',
    coverImageFileId: '',
    kioskImageFileId: '',
    bannerDesktopFileId: '',
    bannerMobileFileId: '',
    videoFileId: '',
    promotionStartDate: '',
    promotionEndDate: '',
  },
})

// Auto-fill from basic info
watchEffect(() => {
  const info = basicInfo.value as any
  if (info) {
    if (info.activityName) values.activityName = info.activityName
    if (info.activityStartDate && info.activityEndDate) {
      values.activityDateDisplay = `${info.activityStartDate} ~ ${info.activityEndDate}`
    }
    if (info.venueIds?.length) values.activityLocationDisplay = info.venueIds.join(', ')
  }
})

// Fields
const activitySummary = useField<string>('activitySummary')
const activityFullDescription = useField<string>('activityFullDescription')
const activityTimeDisplay = useField<string>('activityTimeDisplay')
const ticketInfo = useField<string>('ticketInfo')
const specialNotes = useField<string>('specialNotes')
const customerServicePhone = useField<string>('customerServicePhone')
const customerServiceHours = useField<string>('customerServiceHours')
const relatedWebsites = useField<string>('relatedWebsites')
const promotionStartDate = useField<string>('promotionStartDate')
const promotionEndDate = useField<string>('promotionEndDate')

// File uploads
const listThumbnailFiles = ref<FileInfo[]>([])
const coverImageFiles = ref<FileInfo[]>([])
const kioskImageFiles = ref<FileInfo[]>([])
const bannerDesktopFiles = ref<FileInfo[]>([])
const bannerMobileFiles = ref<FileInfo[]>([])
const videoFiles = ref<FileInfo[]>([])

watch(listThumbnailFiles, (files) => {
  if (files.length && files[0].id) values.listThumbnailFileId = files[0].id
}, { deep: true })
watch(coverImageFiles, (files) => {
  if (files.length && files[0].id) values.coverImageFileId = files[0].id
}, { deep: true })
watch(kioskImageFiles, (files) => {
  if (files.length && files[0].id) values.kioskImageFileId = files[0].id
}, { deep: true })
watch(bannerDesktopFiles, (files) => {
  if (files.length && files[0].id) values.bannerDesktopFileId = files[0].id
}, { deep: true })
watch(bannerMobileFiles, (files) => {
  if (files.length && files[0].id) values.bannerMobileFileId = files[0].id
}, { deep: true })
watch(videoFiles, (files) => {
  if (files.length && files[0].id) values.videoFileId = files[0].id
}, { deep: true })

// Character count for summary
const summaryCharCount = computed(() => activitySummary.value.value?.length ?? 0)

// Auto-save
async function saveFn(data: PromotionForm) {
  await $fetch(`/api/applications/${applicationId}/promotion`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as PromotionForm),
  saveFn,
})

const { completionPercent } = useFormProgress(
  promotionSchema,
  computed(() => values as Record<string, unknown>),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/inspection`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">官網宣傳資料</h1>
        <p class="mt-1 text-sm text-gray-500">提供活動宣傳所需資料</p>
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

    <div class="rounded-lg border border-amber-200 bg-amber-50 p-4">
      <p class="text-sm text-amber-700">
        <LucideAlertTriangle class="inline h-4 w-4 mr-1" />
        活動開始前 7 日需提供完整宣傳資料
      </p>
    </div>

    <form @submit.prevent="onSubmit" class="space-y-6">
      <!-- 活動基本資訊 -->
      <FormSection title="活動基本資訊" :completion-percent="completionPercent">
        <FormField label="活動名稱" name="activityName">
          <input
            :value="values.activityName"
            type="text"
            disabled
            class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500"
          />
        </FormField>

        <FormField label="活動簡介" name="activitySummary" help-text="限150字以內">
          <div class="relative">
            <textarea
              v-model="activitySummary.value.value"
              rows="3"
              maxlength="150"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="請輸入活動簡介（150字以內）"
            />
            <span
              class="absolute bottom-2 right-2 text-xs"
              :class="summaryCharCount > 140 ? 'text-amber-600' : 'text-gray-400'"
            >
              {{ summaryCharCount }}/150
            </span>
          </div>
        </FormField>

        <FormField label="完整介紹" name="activityFullDescription">
          <textarea
            v-model="activityFullDescription.value.value"
            rows="6"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            placeholder="請輸入活動完整介紹"
          />
        </FormField>
      </FormSection>

      <!-- 活動資訊 -->
      <FormSection title="活動資訊">
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField label="活動日期" name="activityDateDisplay">
            <input
              :value="values.activityDateDisplay"
              type="text"
              disabled
              class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500"
            />
          </FormField>

          <FormField label="活動時段" name="activityTimeDisplay" help-text="例：10:00-18:00">
            <input
              v-model="activityTimeDisplay.value.value"
              type="text"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="例：10:00-18:00"
            />
          </FormField>

          <FormField label="活動地點" name="activityLocationDisplay">
            <input
              :value="values.activityLocationDisplay"
              type="text"
              disabled
              class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500"
            />
          </FormField>
        </div>
      </FormSection>

      <!-- 票務資訊 -->
      <FormSection title="票務資訊">
        <FormField label="票種/票價/購票連結" name="ticketInfo" help-text="請填寫票種、票價及購票連結等相關資訊">
          <textarea
            v-model="ticketInfo.value.value"
            rows="4"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            placeholder="例：全票 350元 / 優待票 250元&#10;購票連結：https://..."
          />
        </FormField>
      </FormSection>

      <!-- 注意事項 -->
      <FormSection title="注意事項">
        <FormField label="注意事項" name="specialNotes">
          <textarea
            v-model="specialNotes.value.value"
            rows="4"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            placeholder="請輸入注意事項"
          />
        </FormField>
      </FormSection>

      <!-- 客服資訊 -->
      <FormSection title="客服資訊">
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField label="客服電話" name="customerServicePhone">
            <input
              v-model="customerServicePhone.value.value"
              type="tel"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="請輸入客服電話"
            />
          </FormField>

          <FormField label="客服時段" name="customerServiceHours" help-text="例：週一至週五 09:00-17:00">
            <input
              v-model="customerServiceHours.value.value"
              type="text"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="例：週一至週五 09:00-17:00"
            />
          </FormField>
        </div>
      </FormSection>

      <!-- 相關網站 -->
      <FormSection title="相關網站">
        <FormField label="相關網站" name="relatedWebsites">
          <textarea
            v-model="relatedWebsites.value.value"
            rows="3"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            placeholder="請輸入相關網站連結，每行一個"
          />
        </FormField>
      </FormSection>

      <!-- 圖片上傳 -->
      <FormSection title="圖片上傳" description="請依指定尺寸和大小上傳圖片">
        <FormField label="展覽列表圖示" name="listThumbnailFileId" help-text="尺寸 390x270px，檔案大小上限 200KB">
          <FileUpload
            v-model="listThumbnailFiles"
            accept=".jpg,.png"
            :max-size="200 * 1024"
          />
        </FormField>

        <FormField label="內頁封面圖示" name="coverImageFileId" help-text="尺寸 1100x600px，檔案大小上限 500KB">
          <FileUpload
            v-model="coverImageFiles"
            accept=".jpg,.png"
            :max-size="500 * 1024"
          />
        </FormField>

        <FormField label="電子機台圖示" name="kioskImageFileId" help-text="尺寸 1080x1800px，檔案大小上限 3MB，僅接受 JPG 格式">
          <FileUpload
            v-model="kioskImageFiles"
            accept=".jpg"
            :max-size="3 * 1024 * 1024"
          />
        </FormField>
      </FormSection>

      <!-- 官網 Banner -->
      <FormSection title="官網 Banner" description="非必填，如需於官網首頁輪播請提供">
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField label="桌面版 Banner" name="bannerDesktopFileId" help-text="尺寸 1400x550px，檔案大小上限 500KB">
            <FileUpload
              v-model="bannerDesktopFiles"
              accept=".jpg,.png"
              :max-size="500 * 1024"
            />
          </FormField>

          <FormField label="手機版 Banner" name="bannerMobileFileId" help-text="尺寸 600x700px，檔案大小上限 300KB">
            <FileUpload
              v-model="bannerMobileFiles"
              accept=".jpg,.png"
              :max-size="300 * 1024"
            />
          </FormField>
        </div>
      </FormSection>

      <!-- 影片 -->
      <FormSection title="宣傳影片">
        <FormField label="影片上傳" name="videoFileId">
          <FileUpload
            v-model="videoFiles"
            accept=".mp4,.mov"
            :max-size="100 * 1024 * 1024"
          />
        </FormField>

        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField label="宣傳起始日" name="promotionStartDate">
            <input
              v-model="promotionStartDate.value.value"
              type="date"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>

          <FormField label="宣傳結束日" name="promotionEndDate">
            <input
              v-model="promotionEndDate.value.value"
              type="date"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </FormField>
        </div>
      </FormSection>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/coordination`"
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
