<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { vehicleSchema, type VehicleForm } from '~~/shared/schemas'
import { calculateVehicleCompletionPercent } from '~~/shared/utils/vehicle-progress'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const editState = useApplicationEditState(applicationId)
const formLocked = computed(() => editState.isSectionLocked('vehicle'))

const { data: existing } = await useFetch(`/api/applications/${applicationId}/vehicle`)

const validationSchema = toTypedSchema(vehicleSchema)

type LicensePlateEntry = VehicleForm['licensePlates'][number]

function emptyLicensePlateEntry(): LicensePlateEntry {
  return { plateNumber: '', name: '' }
}

function normalizeLicensePlates(value: unknown): LicensePlateEntry[] {
  if (!Array.isArray(value) || value.length === 0) {
    return [emptyLicensePlateEntry()]
  }

  return value.map((item) => {
    if (typeof item === 'string') {
      return { plateNumber: item, name: '' }
    }

    if (item && typeof item === 'object') {
      const entry = item as Partial<LicensePlateEntry>
      return {
        plateNumber: entry.plateNumber ?? '',
        name: entry.name ?? '',
      }
    }

    return emptyLicensePlateEntry()
  })
}

const existingVehicle = existing.value as Partial<VehicleForm> | null
const initialValues = {
  needsVehicleAccess: existingVehicle?.needsVehicleAccess ?? false,
  vehicleRules: existingVehicle?.vehicleRules ?? {
    weightLimit5Tons: false,
    parkingDirection: false,
    overflowParking: false,
    noSidewalkEntry: false,
    speedLimit20: false,
  },
  licensePlates: normalizeLicensePlates(existingVehicle?.licensePlates),
}

const { handleSubmit, values } = useForm<VehicleForm>({
  validationSchema,
  initialValues,
})

const liveStepperProgress = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${applicationId}`,
  () => ({}),
)

watch(
  () => ({
    needsVehicleAccess: values.needsVehicleAccess,
    vehicleRules: { ...(values.vehicleRules ?? {}) },
    licensePlates: (values.licensePlates ?? []).map(item => ({
      plateNumber: item?.plateNumber ?? '',
      name: item?.name ?? '',
    })),
  }),
  (vehicleData) => {
    liveStepperProgress.value = {
      ...liveStepperProgress.value,
      vehicle: vehicleData,
    }
  },
  { deep: true, immediate: true },
)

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

const licensePlates = useField<LicensePlateEntry[]>('licensePlates')

const canAddPlate = computed(() =>
  (licensePlates.value.value ?? []).every(item => item.plateNumber.trim() && item.name.trim())
)

// License plate management
function addPlate() {
  if (formLocked.value) return

  if (!canAddPlate.value) {
    return
  }

  const plates = licensePlates.value.value ?? []
  licensePlates.value.value = [...plates, emptyLicensePlateEntry()]
}

function removePlate(index: number) {
  if (formLocked.value) return

  const plates = licensePlates.value.value ?? []
  if (plates.length > 1) {
    licensePlates.value.value = plates.filter((_: LicensePlateEntry, i: number) => i !== index)
  }
}

function updatePlate(index: number, field: keyof LicensePlateEntry, value: string) {
  if (formLocked.value) return

  const plates = [...(licensePlates.value.value ?? [])]
  plates[index] = {
    ...emptyLicensePlateEntry(),
    ...plates[index],
    [field]: field === 'plateNumber' ? value.toUpperCase() : value,
  }
  licensePlates.value.value = plates
}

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

const completionPercent = computed(() => calculateVehicleCompletionPercent(values as VehicleForm))

// Navigation
const onSubmit = handleSubmit(async (formValues) => {
  await saveFn(formValues)
  navigateTo(`/apply/${applicationId}/outdoor`)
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
          :disabled="isSaving || formLocked"
          @click="saveNow"
        >
          儲存
        </button>
      </div>
    </div>

    <form @submit.prevent="onSubmit" class="space-y-6">
      <!-- Needs Vehicle Access -->
      <FormSection title="車輛進出需求" access-key="vehicle.demand" :completion-percent="completionPercent">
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
        <FormSection title="車輛進場規範" access-key="vehicle.rules" description="以下規範須全部確認勾選" class="mt-6">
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
          access-key="vehicle.license-plates"
          description="請於進場3日前提供完整車牌號碼"
          class="mt-6"
        >
          <div class="space-y-3">
            <div
              v-for="(plate, index) in (licensePlates.value.value ?? [])"
              :key="index"
              class="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
            >
              <FormField label="車牌號碼" :name="`licensePlates.${index}.plateNumber`" required>
                <input
                  :value="plate.plateNumber"
                  type="text"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm uppercase tracking-wider focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="例如：ABC-1234"
                  @input="updatePlate(index, 'plateNumber', ($event.target as HTMLInputElement).value)"
                />
              </FormField>

              <FormField label="姓名" :name="`licensePlates.${index}.name`" required>
                <input
                  :value="plate.name"
                  type="text"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="請輸入姓名"
                  @input="updatePlate(index, 'name', ($event.target as HTMLInputElement).value)"
                />
              </FormField>

              <button
                type="button"
                class="self-end rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-500 transition-colors disabled:opacity-30"
                :disabled="formLocked || (licensePlates.value.value ?? []).length <= 1"
                @click="removePlate(index)"
              >
                <LucideTrash2 class="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              class="flex items-center gap-2 rounded-lg border border-dashed border-gray-300 px-4 py-2.5 text-sm text-gray-500 hover:border-teal-400 hover:text-teal-600 transition-colors w-full justify-center disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-gray-300 disabled:hover:text-gray-500"
              :disabled="formLocked || !canAddPlate"
              @click="addPlate"
            >
              <LucidePlus class="h-4 w-4" />
              新增車牌與姓名
            </button>

            <p v-if="!canAddPlate" class="text-xs text-amber-600">請先填妥目前所有車牌與姓名組合，再新增下一組。</p>
          </div>

          <div class="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-700">
            <p>
              車牌號碼將用於車牌辨識系統。請務必確認車牌號碼正確，否則車輛將無法進入園區。
            </p>
          </div>
        </FormSection>
      </ConditionalField>

    </form>
  </div>
</template>
