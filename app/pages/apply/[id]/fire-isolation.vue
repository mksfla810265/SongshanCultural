<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { fireIsolationSchema, type FireIsolationForm } from '~~/shared/schemas'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const { data: existing } = await useFetch(`/api/applications/${applicationId}/fire-isolation`)
const { data: basicInfo } = await useFetch(`/api/applications/${applicationId}/basic-info`)

const validationSchema = toTypedSchema(fireIsolationSchema)

const { handleSubmit, values } = useForm<FireIsolationForm>({
  validationSchema,
  initialValues: (existing.value as FireIsolationForm) ?? {
    needsFireIsolation: false,
    activityName: '',
    activityLocation: '',
    siteManager: { name: '', phone: '' },
    isolationStartTime: '',
    isolationEndTime: '',
    reasons: { dustAndConstruction: false, smokeAndFlash: false, other: '' },
    hasWoodwork: '',
    woodworkFloorProtection: false,
    hasSmokeEffects: '',
    smokeEffectFireExtinguisher: false,
    safetyResponsibility: false,
  },
})

// Auto-fill from basic info
watchEffect(() => {
  const info = basicInfo.value as any
  if (info) {
    if (info.activityName) values.activityName = info.activityName
    if (info.venueIds?.length) values.activityLocation = info.venueIds.join(', ')
  }
})

// Fields
const needsFireIsolation = useField<boolean>('needsFireIsolation')
const siteManagerName = useField<string>('siteManager.name')
const siteManagerPhone = useField<string>('siteManager.phone')
const isolationStartTime = useField<string>('isolationStartTime')
const isolationEndTime = useField<string>('isolationEndTime')
const reasonDust = useField<boolean>('reasons.dustAndConstruction')
const reasonSmoke = useField<boolean>('reasons.smokeAndFlash')
const reasonOther = useField<string>('reasons.other')
const hasWoodwork = useField<string>('hasWoodwork')
const woodworkFloorProtection = useField<boolean>('woodworkFloorProtection')
const hasSmokeEffects = useField<string>('hasSmokeEffects')
const smokeEffectFireExtinguisher = useField<boolean>('smokeEffectFireExtinguisher')
const safetyResponsibility = useField<boolean>('safetyResponsibility')

// Auto-save
async function saveFn(data: FireIsolationForm) {
  await $fetch(`/api/applications/${applicationId}/fire-isolation`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as FireIsolationForm),
  saveFn,
})

const { completionPercent } = useFormProgress(
  fireIsolationSchema,
  computed(() => values as Record<string, unknown>),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/vehicle`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">消防隔離申請</h1>
        <p class="mt-1 text-sm text-gray-500">施工或特效需求之消防隔離申請</p>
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
      <!-- 是否需要消防隔離 -->
      <FormSection title="消防隔離需求">
        <FormField label="是否需要消防隔離" name="needsFireIsolation">
          <div class="flex items-center gap-6">
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="needsFireIsolation.value.value"
                type="radio"
                :value="true"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">是</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="needsFireIsolation.value.value"
                type="radio"
                :value="false"
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">否</span>
            </label>
          </div>
        </FormField>
      </FormSection>

      <ConditionalField :visible="!!needsFireIsolation.value.value">
        <!-- 基本消防隔離資訊 -->
        <FormSection title="基本消防隔離資訊" :completion-percent="completionPercent">
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField label="活動名稱" name="activityName">
              <input
                :value="values.activityName"
                type="text"
                disabled
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500"
              />
            </FormField>

            <FormField label="活動地點" name="activityLocation">
              <input
                :value="values.activityLocation"
                type="text"
                disabled
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500"
              />
            </FormField>
          </div>
        </FormSection>

        <!-- 現場管理人 -->
        <FormSection title="現場管理人" class="mt-6">
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField label="姓名" name="siteManager.name" required>
              <input
                v-model="siteManagerName.value.value"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入姓名"
              />
            </FormField>

            <FormField label="手機號碼" name="siteManager.phone" required>
              <input
                v-model="siteManagerPhone.value.value"
                type="tel"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入手機號碼"
              />
            </FormField>
          </div>
        </FormSection>

        <!-- 隔離時間 -->
        <FormSection title="隔離時間" class="mt-6">
          <div class="rounded-lg border border-amber-200 bg-amber-50 p-3 mb-4">
            <p class="text-xs text-amber-700">
              <LucideAlertTriangle class="inline h-3.5 w-3.5 mr-1" />
              注意：22:00 至隔日 07:00 不提供消防隔離服務
            </p>
          </div>

          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField label="隔離開始時間" name="isolationStartTime" required>
              <input
                v-model="isolationStartTime.value.value"
                type="datetime-local"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </FormField>

            <FormField label="隔離結束時間" name="isolationEndTime" required>
              <input
                v-model="isolationEndTime.value.value"
                type="datetime-local"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </FormField>
          </div>
        </FormSection>

        <!-- 木作施工 -->
        <FormSection title="木作施工" class="mt-6">
          <FormField label="是否有木作施工" name="hasWoodwork" required>
            <div class="flex items-center gap-6">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="hasWoodwork.value.value"
                  type="radio"
                  value="yes"
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">是</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="hasWoodwork.value.value"
                  type="radio"
                  value="no"
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">否</span>
              </label>
            </div>
          </FormField>

          <ConditionalField :visible="hasWoodwork.value.value === 'yes'">
            <FormField label="地面保護確認" name="woodworkFloorProtection" class="mt-4">
              <label class="flex items-start gap-3 cursor-pointer">
                <input
                  v-model="woodworkFloorProtection.value.value"
                  type="checkbox"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">
                  確認木作施工期間將做好地面保護措施
                </span>
              </label>
            </FormField>
          </ConditionalField>
        </FormSection>

        <!-- 特效煙霧 -->
        <FormSection title="特效煙霧" class="mt-6">
          <FormField label="是否使用特效煙霧" name="hasSmokeEffects" required>
            <div class="flex items-center gap-6">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="hasSmokeEffects.value.value"
                  type="radio"
                  value="yes"
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">是</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="hasSmokeEffects.value.value"
                  type="radio"
                  value="no"
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">否</span>
              </label>
            </div>
          </FormField>

          <ConditionalField :visible="hasSmokeEffects.value.value === 'yes'">
            <FormField label="滅火器配置確認" name="smokeEffectFireExtinguisher" class="mt-4">
              <label class="flex items-start gap-3 cursor-pointer">
                <input
                  v-model="smokeEffectFireExtinguisher.value.value"
                  type="checkbox"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">
                  確認使用煙霧特效時，現場將備妥滅火器
                </span>
              </label>
            </FormField>
          </ConditionalField>
        </FormSection>

        <!-- 消防隔離原因 -->
        <FormSection title="需啟動消防隔離的原因" class="mt-6">
          <div class="space-y-3">
            <label class="flex items-center gap-3 cursor-pointer">
              <input
                v-model="reasonDust.value.value"
                type="checkbox"
                class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">批土和施工粉塵</span>
            </label>

            <label class="flex items-center gap-3 cursor-pointer">
              <input
                v-model="reasonSmoke.value.value"
                type="checkbox"
                class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">特效煙霧噴煙機和閃光</span>
            </label>

            <FormField label="其他原因" name="reasons.other">
              <textarea
                v-model="reasonOther.value.value"
                rows="2"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="如有其他原因，請說明"
              />
            </FormField>
          </div>
        </FormSection>

        <!-- 安全責任確認 -->
        <FormSection title="安全責任確認" class="mt-6">
          <FormField label="責任確認" name="safetyResponsibility" required>
            <label class="flex items-start gap-3 cursor-pointer">
              <input
                v-model="safetyResponsibility.value.value"
                type="checkbox"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">
                本單位了解消防隔離期間之消防安全責任由申請單位自行負責，
                並確保現場管理人員全程在場監督，如因消防隔離造成之任何損害，
                由申請單位負全責。
              </span>
            </label>
          </FormField>
        </FormSection>
      </ConditionalField>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/fire-protection`"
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
