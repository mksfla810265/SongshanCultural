<script setup lang="ts">
import { useForm, useField, useFieldArray } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { electricitySchema, type ElectricityForm } from '~~/shared/schemas'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const { data: existing } = await useFetch(`/api/applications/${applicationId}/electricity`)

const validationSchema = toTypedSchema(electricitySchema)

const { handleSubmit, values } = useForm<ElectricityForm>({
  validationSchema,
  initialValues: (existing.value as ElectricityForm) ?? {
    needsElectricity: false,
    electricianName: '',
    electricianPhone: '',
    electricianLicenseFileId: '',
    estimatedPowerAmps: undefined,
    maxBreakerSpec: '',
    phaseR: undefined,
    phaseS: undefined,
    phaseT: undefined,
    needs24Hour: false,
    has24HourBreaker: false,
    equipment24Hour: '',
    needsOutdoorPower: false,
    hasOutdoorBreakerAndRCD: false,
    outdoorEquipment: '',
    purposes: {
      stageLighting: false,
      exhibitionLighting: false,
      exhibitPower: false,
      hairStyling: false,
      videoStreaming: false,
      catering: false,
      other: '',
    },
    smallEquipmentOnly: false,
    smallEquipmentList: [],
    cableFixedToWall: false,
  },
})

// Top-level fields
const needsElectricity = useField<boolean>('needsElectricity')
const electricianName = useField<string>('electricianName')
const electricianPhone = useField<string>('electricianPhone')
const electricianLicenseFileId = useField<string>('electricianLicenseFileId')
const estimatedPowerAmps = useField<number>('estimatedPowerAmps')
const maxBreakerSpec = useField<string>('maxBreakerSpec')
const phaseR = useField<number>('phaseR')
const phaseS = useField<number>('phaseS')
const phaseT = useField<number>('phaseT')

const needs24Hour = useField<boolean>('needs24Hour')
const has24HourBreaker = useField<boolean>('has24HourBreaker')
const equipment24Hour = useField<string>('equipment24Hour')

const needsOutdoorPower = useField<boolean>('needsOutdoorPower')
const hasOutdoorBreakerAndRCD = useField<boolean>('hasOutdoorBreakerAndRCD')
const outdoorEquipment = useField<string>('outdoorEquipment')

// Purposes
const purposeStageLighting = useField<boolean>('purposes.stageLighting')
const purposeExhibitionLighting = useField<boolean>('purposes.exhibitionLighting')
const purposeExhibitPower = useField<boolean>('purposes.exhibitPower')
const purposeHairStyling = useField<boolean>('purposes.hairStyling')
const purposeVideoStreaming = useField<boolean>('purposes.videoStreaming')
const purposeCatering = useField<boolean>('purposes.catering')
const purposeOther = useField<string>('purposes.other')

const purposeItems = [
  { field: purposeStageLighting, label: '舞台燈光' },
  { field: purposeExhibitionLighting, label: '展場照明' },
  { field: purposeExhibitPower, label: '展品用電' },
  { field: purposeHairStyling, label: '美髮造型' },
  { field: purposeVideoStreaming, label: '影音串流' },
  { field: purposeCatering, label: '餐飲設備' },
]

// Small equipment
const smallEquipmentOnly = useField<boolean>('smallEquipmentOnly')
const { fields: equipmentFields, push: pushEquipment, remove: removeEquipment } = useFieldArray('smallEquipmentList')

function addEquipment() {
  pushEquipment({ name: '', quantity: 1, powerSpec: '', dimensions: '', notes: '' })
}

function removeEquipmentRow(index: number) {
  removeEquipment(index)
}

// Cable rule
const cableFixedToWall = useField<boolean>('cableFixedToWall')

// Auto-save
async function saveFn(data: ElectricityForm) {
  await $fetch(`/api/applications/${applicationId}/electricity`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as ElectricityForm),
  saveFn,
})

const { completionPercent } = useFormProgress(
  electricitySchema,
  computed(() => values as Record<string, unknown>),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/fire-protection`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">用電申請</h1>
        <p class="mt-1 text-sm text-gray-500">請填寫用電需求相關資料</p>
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
      <!-- Needs Electricity Toggle -->
      <FormSection title="用電需求">
        <label class="flex items-center gap-3 rounded-lg border border-gray-200 p-4 cursor-pointer hover:bg-gray-50">
          <input
            type="checkbox"
            v-model="needsElectricity.value.value"
            class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
          />
          <div>
            <p class="text-sm font-medium text-gray-700">本次活動需要用電</p>
            <p class="text-xs text-gray-500">勾選後將顯示用電申請相關欄位</p>
          </div>
        </label>
      </FormSection>

      <ConditionalField :visible="needsElectricity.value.value === true">
        <!-- 電氣技師 -->
        <FormSection title="電氣技師資料" class="mt-6">
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField label="電氣技師姓名" name="electricianName" required>
              <input
                v-model="electricianName.value.value"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入電氣技師姓名"
              />
            </FormField>

            <FormField label="電氣技師聯絡電話" name="electricianPhone" required>
              <input
                v-model="electricianPhone.value.value"
                type="tel"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="請輸入聯絡電話"
              />
            </FormField>
          </div>

          <FormField label="電氣技師證照" name="electricianLicenseFileId">
            <FileUpload
              v-model="electricianLicenseFileId.value.value"
              :application-id="applicationId"
              accept=".pdf,.jpg,.png"
              label="上傳電氣技師證照"
            />
          </FormField>
        </FormSection>

        <!-- 預估電力 -->
        <FormSection title="預估用電量" class="mt-6">
          <FormField label="預計使用電力 (安培)" name="estimatedPowerAmps">
            <input
              v-model.number="estimatedPowerAmps.value.value"
              type="number"
              min="0"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="請輸入安培數"
            />
          </FormField>

          <FormField label="最大開關箱規格" name="maxBreakerSpec">
            <input
              v-model="maxBreakerSpec.value.value"
              type="text"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="例如：3P 100A"
            />
          </FormField>

          <div>
            <p class="mb-3 text-sm font-medium text-gray-700">各相預估電力 (安培)</p>
            <div class="grid grid-cols-3 gap-4">
              <FormField label="R 相" name="phaseR">
                <input
                  v-model.number="phaseR.value.value"
                  type="number"
                  min="0"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="R"
                />
              </FormField>
              <FormField label="S 相" name="phaseS">
                <input
                  v-model.number="phaseS.value.value"
                  type="number"
                  min="0"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="S"
                />
              </FormField>
              <FormField label="T 相" name="phaseT">
                <input
                  v-model.number="phaseT.value.value"
                  type="number"
                  min="0"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="T"
                />
              </FormField>
            </div>
          </div>
        </FormSection>

        <!-- 24小時用電 -->
        <FormSection title="24小時用電" class="mt-6">
          <label class="flex items-center gap-3 rounded-lg border border-gray-200 p-4 cursor-pointer hover:bg-gray-50">
            <input
              type="checkbox"
              v-model="needs24Hour.value.value"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <div>
              <p class="text-sm font-medium text-gray-700">需要24小時用電</p>
              <p class="text-xs text-gray-500">閉館期間仍需持續供電</p>
            </div>
          </label>

          <ConditionalField :visible="needs24Hour.value.value === true">
            <div class="space-y-4 mt-4">
              <label class="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <input
                  type="checkbox"
                  v-model="has24HourBreaker.value.value"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-amber-800">
                  已自備獨立開關箱，24小時用電設備將接於獨立迴路
                </span>
              </label>

              <FormField label="24小時用電設備說明" name="equipment24Hour">
                <textarea
                  v-model="equipment24Hour.value.value"
                  rows="2"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="請說明需24小時供電之設備名稱及用途"
                />
              </FormField>
            </div>
          </ConditionalField>
        </FormSection>

        <!-- 戶外用電 -->
        <FormSection title="戶外用電" class="mt-6">
          <label class="flex items-center gap-3 rounded-lg border border-gray-200 p-4 cursor-pointer hover:bg-gray-50">
            <input
              type="checkbox"
              v-model="needsOutdoorPower.value.value"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <div>
              <p class="text-sm font-medium text-gray-700">需要戶外用電</p>
              <p class="text-xs text-gray-500">戶外場地需要電力供應</p>
            </div>
          </label>

          <ConditionalField :visible="needsOutdoorPower.value.value === true">
            <div class="space-y-4 mt-4">
              <label class="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <input
                  type="checkbox"
                  v-model="hasOutdoorBreakerAndRCD.value.value"
                  class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm text-amber-800">
                  已自備戶外用開關箱，並配備漏電斷路器 (RCD)
                </span>
              </label>

              <FormField label="戶外用電設備說明" name="outdoorEquipment">
                <textarea
                  v-model="outdoorEquipment.value.value"
                  rows="2"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="請說明戶外用電設備名稱及用途"
                />
              </FormField>
            </div>
          </ConditionalField>
        </FormSection>

        <!-- 用途 -->
        <FormSection title="用電用途" class="mt-6">
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label
              v-for="item in purposeItems"
              :key="item.label"
              class="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2.5 cursor-pointer transition-colors hover:bg-gray-50"
              :class="{ 'border-teal-500 bg-teal-50': item.field.value.value }"
            >
              <input
                type="checkbox"
                v-model="item.field.value.value"
                class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm">{{ item.label }}</span>
            </label>
          </div>

          <FormField label="其他用途" name="purposes.other">
            <input
              v-model="purposeOther.value.value"
              type="text"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              placeholder="如有其他用途，請說明"
            />
          </FormField>
        </FormSection>

        <!-- 僅有1至3項電器 -->
        <FormSection title="少量電器設備" class="mt-6">
          <label class="flex items-center gap-3 rounded-lg border border-gray-200 p-4 cursor-pointer hover:bg-gray-50">
            <input
              type="checkbox"
              v-model="smallEquipmentOnly.value.value"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <div>
              <p class="text-sm font-medium text-gray-700">僅有1至3項電器</p>
              <p class="text-xs text-gray-500">需經園區評估同意，免附電氣技師證照</p>
            </div>
          </label>

          <ConditionalField :visible="smallEquipmentOnly.value.value === true">
            <div class="space-y-4 mt-4">
              <p class="text-sm text-gray-600">請列出所有電器設備：</p>

              <!-- Equipment table -->
              <div class="overflow-x-auto">
                <table class="w-full text-sm">
                  <thead>
                    <tr class="border-b border-gray-200 text-left text-gray-600">
                      <th class="pb-2 pr-2 font-medium">設備名稱</th>
                      <th class="pb-2 pr-2 font-medium w-20">數量</th>
                      <th class="pb-2 pr-2 font-medium">電力規格</th>
                      <th class="pb-2 pr-2 font-medium">尺寸</th>
                      <th class="pb-2 pr-2 font-medium">備註</th>
                      <th class="pb-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="(field, index) in equipmentFields"
                      :key="field.key"
                      class="border-b border-gray-100"
                    >
                      <td class="py-2 pr-2">
                        <input
                          v-model="field.value.name"
                          type="text"
                          class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                          placeholder="名稱"
                        />
                      </td>
                      <td class="py-2 pr-2">
                        <input
                          v-model.number="field.value.quantity"
                          type="number"
                          min="1"
                          class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                        />
                      </td>
                      <td class="py-2 pr-2">
                        <input
                          v-model="field.value.powerSpec"
                          type="text"
                          class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                          placeholder="例如：110V/500W"
                        />
                      </td>
                      <td class="py-2 pr-2">
                        <input
                          v-model="field.value.dimensions"
                          type="text"
                          class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                          placeholder="長x寬x高"
                        />
                      </td>
                      <td class="py-2 pr-2">
                        <input
                          v-model="field.value.notes"
                          type="text"
                          class="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                          placeholder="備註"
                        />
                      </td>
                      <td class="py-2">
                        <button
                          type="button"
                          class="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-500"
                          @click="removeEquipmentRow(index)"
                        >
                          <LucideTrash2 class="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                class="flex items-center gap-2 rounded-lg border border-dashed border-gray-300 px-4 py-2 text-sm text-gray-500 hover:border-teal-400 hover:text-teal-600 transition-colors"
                :disabled="equipmentFields.length >= 3"
                @click="addEquipment"
              >
                <LucidePlus class="h-4 w-4" />
                新增設備（最多3項）
              </button>
            </div>
          </ConditionalField>
        </FormSection>

        <!-- 用電規則 -->
        <FormSection title="用電規則確認" class="mt-6">
          <label class="flex items-start gap-3 rounded-lg border border-gray-200 p-4 hover:bg-gray-50">
            <input
              type="checkbox"
              v-model="cableFixedToWall.value.value"
              class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <div class="text-sm text-gray-700 space-y-1">
              <p class="font-medium">用電線路固定規範確認</p>
              <p class="text-gray-500">
                所有電纜線路須沿牆面或地面固定，不得懸掛於空中，並以護條保護避免絆倒風險。
              </p>
            </div>
          </label>
        </FormSection>
      </ConditionalField>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply/${applicationId}/activity-flow`"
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
