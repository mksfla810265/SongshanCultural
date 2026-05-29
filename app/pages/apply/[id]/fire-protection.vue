<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { fireProtectionSchema, type FireProtectionForm } from '~~/shared/schemas'
import type { FileInfo } from '~/components/form/FileUpload.vue'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const { data: existing } = await useFetch(`/api/applications/${applicationId}/fire-protection`)
const { data: basicInfo } = await useFetch(`/api/applications/${applicationId}/basic-info`)

const validationSchema = toTypedSchema(fireProtectionSchema)

const { handleSubmit, values } = useForm<FireProtectionForm>({
  validationSchema,
  initialValues: (existing.value as FireProtectionForm) ?? {
    activityName: '',
    activityLocation: '',
    maxCapacity: 0,
    constructionCompany: '',
    commander: { name: '', phone: '' },
    viceCommander: { name: '', phone: '' },
    reporterLeader: { name: '', phone: '' },
    firefighterLeader: { name: '', phone: '' },
    guideLeader: { name: '', phone: '' },
    emergencyContact: { name: '', phone: '' },
    hardwareManager: { name: '', phone: '' },
    evacuationPlanFileId: '',
    fireExtinguisherPlacement: false,
    minFireExtinguishers: 0,
    personnelDeploymentFileId: '',
    guideTeamConfirm: false,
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

// Fields - basic info
const maxCapacity = useField<number>('maxCapacity')
const constructionCompany = useField<string>('constructionCompany')

// Fields - team members
const commanderName = useField<string>('commander.name')
const commanderPhone = useField<string>('commander.phone')
const viceCommanderName = useField<string>('viceCommander.name')
const viceCommanderPhone = useField<string>('viceCommander.phone')
const reporterLeaderName = useField<string>('reporterLeader.name')
const reporterLeaderPhone = useField<string>('reporterLeader.phone')
const firefighterLeaderName = useField<string>('firefighterLeader.name')
const firefighterLeaderPhone = useField<string>('firefighterLeader.phone')
const guideLeaderName = useField<string>('guideLeader.name')
const guideLeaderPhone = useField<string>('guideLeader.phone')
const emergencyContactName = useField<string>('emergencyContact.name')
const emergencyContactPhone = useField<string>('emergencyContact.phone')
const hardwareManagerName = useField<string>('hardwareManager.name')
const hardwareManagerPhone = useField<string>('hardwareManager.phone')

// Fields - uploads and confirms
const fireExtinguisherPlacement = useField<boolean>('fireExtinguisherPlacement')
const guideTeamConfirm = useField<boolean>('guideTeamConfirm')

// File uploads (local state mapped to form field IDs)
const evacuationPlanFiles = ref<FileInfo[]>([])
const personnelDeploymentFiles = ref<FileInfo[]>([])

watch(evacuationPlanFiles, (files) => {
  if (files.length && files[0].id) values.evacuationPlanFileId = files[0].id
}, { deep: true })

watch(personnelDeploymentFiles, (files) => {
  if (files.length && files[0].id) values.personnelDeploymentFileId = files[0].id
}, { deep: true })

// Team member roles for the table
const teamRoles = [
  { key: 'commander', label: '隊長', nameField: commanderName, phoneField: commanderPhone },
  { key: 'viceCommander', label: '副隊長', nameField: viceCommanderName, phoneField: viceCommanderPhone },
  { key: 'reporterLeader', label: '通報班長', nameField: reporterLeaderName, phoneField: reporterLeaderPhone },
  { key: 'firefighterLeader', label: '滅火班長', nameField: firefighterLeaderName, phoneField: firefighterLeaderPhone },
  { key: 'guideLeader', label: '引導班長', nameField: guideLeaderName, phoneField: guideLeaderPhone },
] as const

// Auto-save
async function saveFn(data: FireProtectionForm) {
  await $fetch(`/api/applications/${applicationId}/fire-protection`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as FireProtectionForm),
  saveFn,
})

const { completionPercent, isComplete } = useFormProgress(
  fireProtectionSchema,
  computed(() => values as Record<string, unknown>),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/fire-isolation`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">消防防護計畫</h1>
        <p class="mt-1 text-sm text-gray-500">消防編組及避難動線規劃</p>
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
      <!-- 基本消防資訊 -->
      <FormSection title="基本消防資訊" :completion-percent="completionPercent">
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

          <FormField label="容留人數上限" name="maxCapacity" required>
            <input
              id="maxCapacity"
              v-model.number="maxCapacity.value.value"
              type="number"
              min="1"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="請輸入容留人數上限"
            />
          </FormField>

          <FormField label="施工廠商" name="constructionCompany">
            <input
              id="constructionCompany"
              v-model="constructionCompany.value.value"
              type="text"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="請輸入施工廠商名稱"
            />
          </FormField>
        </div>
      </FormSection>

      <!-- 消防編組人員 -->
      <FormSection title="消防編組人員" description="以下編組人員皆需為不同人">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-gray-200">
                <th class="px-3 py-2 text-left font-medium text-gray-600">職位</th>
                <th class="px-3 py-2 text-left font-medium text-gray-600">姓名</th>
                <th class="px-3 py-2 text-left font-medium text-gray-600">手機號碼</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="role in teamRoles" :key="role.key" class="border-b border-gray-100">
                <td class="px-3 py-3 font-medium text-gray-700">{{ role.label }}</td>
                <td class="px-3 py-2">
                  <input
                    v-model="role.nameField.value.value"
                    type="text"
                    class="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    placeholder="姓名"
                  />
                </td>
                <td class="px-3 py-2">
                  <input
                    v-model="role.phoneField.value.value"
                    type="tel"
                    class="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    placeholder="手機號碼"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 班長職責說明 -->
        <div class="mt-6 space-y-4">
          <div class="rounded-lg border border-amber-200 bg-amber-50 p-4">
            <h4 class="mb-2 text-sm font-semibold text-amber-800">通報班長職責</h4>
            <ul class="space-y-1 text-xs text-amber-700">
              <li>1. 撥打 119 報案，說明火災地點、燃燒物質、火勢大小</li>
              <li>2. 廣播範本：「各位觀眾，本場館現在發生緊急狀況，請依照現場工作人員引導，由最近的安全出口離開，請勿搭乘電梯」</li>
            </ul>
          </div>

          <div class="rounded-lg border border-red-200 bg-red-50 p-4">
            <h4 class="mb-2 text-sm font-semibold text-red-800">滅火班長職責</h4>
            <ul class="space-y-1 text-xs text-red-700">
              <li>1. 使用滅火器步驟：拉插銷、拿噴管、壓把手、朝火源底部掃射</li>
              <li>2. 使用室內消防栓步驟：打開箱門、取出瞄子、轉開水閥、朝火源射水</li>
            </ul>
          </div>

          <div class="rounded-lg border border-blue-200 bg-blue-50 p-4">
            <h4 class="mb-2 text-sm font-semibold text-blue-800">引導班長職責</h4>
            <ul class="space-y-1 text-xs text-blue-700">
              <li>1. 引導觀眾依避難動線疏散至安全區域</li>
              <li>2. 關閉防火門及安全門</li>
              <li>3. 確認所有人員已完成疏散</li>
            </ul>
          </div>
        </div>
      </FormSection>

      <!-- 緊急聯絡人 -->
      <FormSection title="緊急聯絡人員">
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div class="space-y-4">
            <h4 class="text-sm font-medium text-gray-700">申請單位緊急聯絡負責人</h4>
            <FormField label="姓名" name="emergencyContact.name" required>
              <input
                v-model="emergencyContactName.value.value"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入姓名"
              />
            </FormField>
            <FormField label="手機號碼" name="emergencyContact.phone" required>
              <input
                v-model="emergencyContactPhone.value.value"
                type="tel"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入手機號碼"
              />
            </FormField>
          </div>

          <div class="space-y-4">
            <h4 class="text-sm font-medium text-gray-700">硬體負責人員</h4>
            <FormField label="姓名" name="hardwareManager.name" required>
              <input
                v-model="hardwareManagerName.value.value"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入姓名"
              />
            </FormField>
            <FormField label="手機號碼" name="hardwareManager.phone" required>
              <input
                v-model="hardwareManagerPhone.value.value"
                type="tel"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入手機號碼"
              />
            </FormField>
          </div>
        </div>
      </FormSection>

      <!-- 避難動線和消防配置圖 -->
      <FormSection title="避難動線和消防配置圖">
        <FormField label="避難動線圖上傳" name="evacuationPlanFileId" required>
          <FileUpload
            v-model="evacuationPlanFiles"
            accept=".pdf,.jpg,.png"
            :max-size="10 * 1024 * 1024"
          />
        </FormField>

        <FormField label="滅火器配置確認" name="fireExtinguisherPlacement" required>
          <label class="flex items-start gap-3 cursor-pointer">
            <input
              v-model="fireExtinguisherPlacement.value.value"
              type="checkbox"
              class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <span class="text-sm text-gray-700">
              確認每個隔間都需要放置滅火器，且滅火器位置已標示於配置圖中
            </span>
          </label>
        </FormField>
      </FormSection>

      <!-- 通報滅火引導人員配置圖 -->
      <FormSection title="通報滅火引導人員配置圖">
        <FormField label="人員配置圖上傳" name="personnelDeploymentFileId" required>
          <FileUpload
            v-model="personnelDeploymentFiles"
            accept=".pdf,.jpg,.png"
            :max-size="10 * 1024 * 1024"
          />
        </FormField>

        <div class="rounded-lg border border-blue-200 bg-blue-50 p-4">
          <h4 class="mb-2 text-sm font-semibold text-blue-800">人員配置基本要求</h4>
          <ul class="space-y-1 text-xs text-blue-700">
            <li>引導班：至少 7 位</li>
            <li>滅火班：至少 4 位</li>
            <li>通報班：至少 2 位</li>
          </ul>
        </div>

        <FormField label="人員配置確認" name="guideTeamConfirm">
          <label class="flex items-start gap-3 cursor-pointer">
            <input
              v-model="guideTeamConfirm.value.value"
              type="checkbox"
              class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <span class="text-sm text-gray-700">
              確認人員配置圖中已包含引導班7位、滅火班4位、通報班2位之配置
            </span>
          </label>
        </FormField>
      </FormSection>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/electricity`"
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
