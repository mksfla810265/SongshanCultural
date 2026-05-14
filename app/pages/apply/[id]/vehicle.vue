<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { vehicleSchema, type VehicleForm } from '~~/shared/schemas'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

const { data: existing } = await useFetch(`/api/applications/${applicationId}/vehicle`)

const validationSchema = toTypedSchema(vehicleSchema)

const { handleSubmit, values } = useForm<VehicleForm>({
  validationSchema,
  initialValues: (existing.value as VehicleForm) ?? {
    needsVehicleAccess: false,
    vehicleRules: {
      weightLimit5Tons: false,
      parkingDirection: false,
      overflowParking: false,
      noSidewalkEntry: false,
      speedLimit20: false,
    },
    licensePlates: [''],
    vehicleEntryTime: '',
    vehicleMoveBefore10am: false,
  },
})

// Fields
const needsVehicleAccess = useField<boolean>('needsVehicleAccess')

const ruleWeightLimit = useField<boolean>('vehicleRules.weightLimit5Tons')
const ruleParkingDirection = useField<boolean>('vehicleRules.parkingDirection')
const ruleOverflowParking = useField<boolean>('vehicleRules.overflowParking')
const ruleNoSidewalk = useField<boolean>('vehicleRules.noSidewalkEntry')
const ruleSpeedLimit = useField<boolean>('vehicleRules.speedLimit20')

const vehicleRuleItems = [
  { field: ruleWeightLimit, label: '車輛總重不得超過5噸（含車輛自重及裝載物品）' },
  { field: ruleParkingDirection, label: '車輛進入園區後須依指定方向停放，不得任意迴轉' },
  { field: ruleOverflowParking, label: '園區內無法停放之車輛，須自行安排園區外停車位' },
  { field: ruleNoSidewalk, label: '車輛不得行駛於人行道或非車行區域' },
  { field: ruleSpeedLimit, label: '園區內車速不得超過時速20公里' },
]

const licensePlates = useField<string[]>('licensePlates')
const vehicleEntryTime = useField<string>('vehicleEntryTime')
const vehicleMoveBefore10am = useField<boolean>('vehicleMoveBefore10am')

// License plate management
function addPlate() {
  const plates = licensePlates.value.value ?? []
  licensePlates.value.value = [...plates, '']
}

function removePlate(index: number) {
  const plates = licensePlates.value.value ?? []
  if (plates.length > 1) {
    licensePlates.value.value = plates.filter((_: string, i: number) => i !== index)
  }
}

function updatePlate(index: number, value: string) {
  const plates = [...(licensePlates.value.value ?? [])]
  plates[index] = value.toUpperCase()
  licensePlates.value.value = plates
}

// Entry time options
const entryTimeOptions = [
  { value: '10-20', label: '10:00 - 20:00（一般時段）' },
  { value: '6-10-20-24', label: '06:00 - 10:00 / 20:00 - 24:00（延長時段）' },
]

// All rules checked
const allRulesChecked = computed(() =>
  vehicleRuleItems.every(item => item.field.value.value === true)
)

// Auto-save
async function saveFn(data: VehicleForm) {
  await $fetch(`/api/applications/${applicationId}/vehicle`, {
    method: 'PUT',
    body: data,
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as VehicleForm),
  saveFn,
})

const { completionPercent } = useFormProgress(
  vehicleSchema,
  computed(() => values as Record<string, unknown>),
)

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  // Navigate to next step (fire-protection or next available)
  navigateTo(`/apply/${applicationId}/fire-protection`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">車輛申請</h1>
        <p class="mt-1 text-sm text-gray-500">如需車輛進出園區，請填寫以下資料</p>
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
      <!-- Needs Vehicle Access -->
      <FormSection title="車輛進出需求">
        <label class="flex items-center gap-3 rounded-lg border border-gray-200 p-4 cursor-pointer hover:bg-gray-50">
          <input
            type="checkbox"
            v-model="needsVehicleAccess.value.value"
            class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
          />
          <div>
            <p class="text-sm font-medium text-gray-700">本次活動需要車輛進出園區</p>
            <p class="text-xs text-gray-500">勾選後將顯示車輛申請相關欄位</p>
          </div>
        </label>
      </FormSection>

      <ConditionalField :visible="needsVehicleAccess.value.value === true">
        <!-- Vehicle Rules Checklist -->
        <FormSection title="車輛進場規範" description="以下規範須全部確認勾選" class="mt-6">
          <div class="space-y-3">
            <label
              v-for="item in vehicleRuleItems"
              :key="item.label"
              class="flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors"
              :class="item.field.value.value
                ? 'border-teal-200 bg-teal-50'
                : 'border-gray-200 hover:bg-gray-50'"
            >
              <input
                type="checkbox"
                v-model="item.field.value.value"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">{{ item.label }}</span>
            </label>
          </div>

          <div
            v-if="!allRulesChecked"
            class="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700"
          >
            請確認並勾選全部車輛進場規範後才能送出
          </div>
        </FormSection>

        <!-- License Plates -->
        <FormSection
          title="車牌號碼"
          description="請於進場3日前提供完整車牌號碼"
          class="mt-6"
        >
          <div class="space-y-3">
            <div
              v-for="(plate, index) in (licensePlates.value.value ?? [])"
              :key="index"
              class="flex items-center gap-3"
            >
              <div class="flex-1">
                <input
                  :value="plate"
                  type="text"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm uppercase tracking-wider focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="例如：ABC-1234"
                  @input="updatePlate(index, ($event.target as HTMLInputElement).value)"
                />
              </div>
              <button
                type="button"
                class="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-500 transition-colors disabled:opacity-30"
                :disabled="(licensePlates.value.value ?? []).length <= 1"
                @click="removePlate(index)"
              >
                <LucideTrash2 class="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              class="flex items-center gap-2 rounded-lg border border-dashed border-gray-300 px-4 py-2.5 text-sm text-gray-500 hover:border-teal-400 hover:text-teal-600 transition-colors w-full justify-center"
              @click="addPlate"
            >
              <LucidePlus class="h-4 w-4" />
              新增車牌
            </button>
          </div>

          <div class="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-700">
            <p>
              車牌號碼將用於車牌辨識系統。請務必確認車牌號碼正確，否則車輛將無法進入園區。
            </p>
          </div>
        </FormSection>

        <!-- Vehicle Entry Time -->
        <FormSection title="車輛進場時間" class="mt-6">
          <FormField label="車輛進場時段" name="vehicleEntryTime" required>
            <div class="space-y-2">
              <label
                v-for="option in entryTimeOptions"
                :key="option.value"
                class="flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors"
                :class="vehicleEntryTime.value.value === option.value
                  ? 'border-teal-500 bg-teal-50'
                  : 'border-gray-200 hover:bg-gray-50'"
              >
                <input
                  type="radio"
                  v-model="vehicleEntryTime.value.value"
                  :value="option.value"
                  class="border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm">{{ option.label }}</span>
              </label>
            </div>
          </FormField>

          <label class="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 mt-4">
            <input
              type="checkbox"
              v-model="vehicleMoveBefore10am.value.value"
              class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <span class="text-sm text-amber-800">
              已知悉車輛須於上午 10:00 前移出園區（活動開館日）
            </span>
          </label>
        </FormSection>
      </ConditionalField>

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
