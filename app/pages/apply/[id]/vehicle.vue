<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { vehicleSchema, type VehicleForm } from '~~/shared/schemas'
import { calculateVehicleCompletionPercent } from '~~/shared/utils/vehicle-progress'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()
const editState = useApplicationEditState(applicationId)
const formLocked = computed(() => editState.isSectionLocked('vehicle'))

const { data: existing } = await useFetch(`/api/applications/${applicationId}/vehicle`)

const validationSchema = toTypedSchema(vehicleSchema)

type LicensePlateEntry = VehicleForm['licensePlates'][number]

function emptyLicensePlateEntry(): LicensePlateEntry {
  return { plateNumber: '' }
}

function normalizeLicensePlates(value: unknown): LicensePlateEntry[] {
  if (!Array.isArray(value) || value.length === 0) {
    return [emptyLicensePlateEntry()]
  }

  return value.map((item) => {
    if (typeof item === 'string') {
      return { plateNumber: item }
    }

    if (item && typeof item === 'object') {
      const entry = item as Partial<LicensePlateEntry>
      return {
        plateNumber: entry.plateNumber ?? '',
      }
    }

    return emptyLicensePlateEntry()
  })
}

function normalizeVehicleRules(value: unknown): VehicleForm['vehicleRules'] {
  const source = value && typeof value === 'object'
    ? value as Partial<VehicleForm['vehicleRules']>
    : {}

  return {
    unloadingRouteHours: source.unloadingRouteHours === true,
    daytimeTemporaryZoneHours: source.daytimeTemporaryZoneHours === true,
    advanceVehicleRegistration: source.advanceVehicleRegistration === true,
    temporaryVehicleChangeProcedure: source.temporaryVehicleChangeProcedure === true,
    vehicleWeightAndSpeedLimits: source.vehicleWeightAndSpeedLimits === true,
    engineOffAndParkingLimit: source.engineOffAndParkingLimit === true,
    violationPenalty: source.violationPenalty === true,
    vehicleManagementGuidelines: source.vehicleManagementGuidelines === true,
  }
}

function normalizeVehicleAccessSelection(value: Partial<VehicleForm> | null) {
  if (typeof value?.needsVehicleAccess !== 'boolean') return undefined
  if (value.needsVehicleAccess === true) return true

  const hasPersistedVehicleDetails = value.vehicleRules != null
    || Array.isArray(value.licensePlates)

  return hasPersistedVehicleDetails ? false : undefined
}

const existingVehicle = existing.value as Partial<VehicleForm> | null
const initialValues = {
  needsVehicleAccess: normalizeVehicleAccessSelection(existingVehicle),
  vehicleRules: normalizeVehicleRules(existingVehicle?.vehicleRules),
  responsiblePerson: existingVehicle?.responsiblePerson ?? '',
  contactPhone: existingVehicle?.contactPhone ?? '',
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
    responsiblePerson: values.responsiblePerson ?? '',
    contactPhone: values.contactPhone ?? '',
    licensePlates: (values.licensePlates ?? []).map(item => ({
      plateNumber: item?.plateNumber ?? '',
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
const responsiblePerson = useField<string>('responsiblePerson')
const contactPhone = useField<string>('contactPhone')

const ruleUnloadingRouteHours = useField<boolean>('vehicleRules.unloadingRouteHours')
const ruleDaytimeTemporaryZoneHours = useField<boolean>('vehicleRules.daytimeTemporaryZoneHours')
const ruleAdvanceVehicleRegistration = useField<boolean>('vehicleRules.advanceVehicleRegistration')
const ruleTemporaryVehicleChangeProcedure = useField<boolean>('vehicleRules.temporaryVehicleChangeProcedure')
const ruleVehicleWeightAndSpeedLimits = useField<boolean>('vehicleRules.vehicleWeightAndSpeedLimits')
const ruleEngineOffAndParkingLimit = useField<boolean>('vehicleRules.engineOffAndParkingLimit')
const ruleViolationPenalty = useField<boolean>('vehicleRules.violationPenalty')
const ruleVehicleManagementGuidelines = useField<boolean>('vehicleRules.vehicleManagementGuidelines')

const vehicleRuleItems = [
  { field: ruleUnloadingRouteHours, label: '【卸貨動線】停放時段：每日上午06:00~10:00、晚間20:00~24:00' },
  { field: ruleDaytimeTemporaryZoneHours, label: '【日間臨時區】停放時段：每日10:00~20:00' },
  { field: ruleAdvanceVehicleRegistration, label: '若有裝卸貨物需求，應於入園前三日，於本電子系統登記車號。' },
  { field: ruleTemporaryVehicleChangeProcedure, label: '若臨時變更申請後之卸貨車輛(車牌號碼)，應由場地使用負責人於園區車道入口保全哨點，現場填寫「松山文創園區臨時車輛進出申請表」，依規定行駛與停放。' },
  { field: ruleVehicleWeightAndSpeedLimits, label: '入園卸貨車輛限重5噸(含)以下之車輛，行車速度以20公里/小時為限，如停放位置已滿，須等候入園不得任意停放。' },
  { field: ruleEngineOffAndParkingLimit, label: '入園車輛到達定位後，必須關閉引擎，停放時間不得超於30分鐘。' },
  { field: ruleViolationPenalty, label: '車輛未依規定停放(斜停、超時、超速行駛、擋住通道等)，不服從管理(保全)人員指引改善者均屬違規；對違規車輛本園區得連續對申請單位計罰處理。' },
  { field: ruleVehicleManagementGuidelines, label: '其他未盡事宜，遵循「松山文創園區車輛管理要點」規範辦理。' },
]

const vehicleNoticeItems = [
  '車牌號碼將用於車牌辨識系統。請務必確認車牌號碼正確，否則車輛將無法進入園區。',
]

const licensePlates = useField<LicensePlateEntry[]>('licensePlates')

const canAddPlate = computed(() =>
  (licensePlates.value.value ?? []).every(item => item.plateNumber.trim())
)

// License plate management
function addPlate() {
  if (formLocked.value) return

  if (!canAddPlate.value) {
    notificationStore.add(
      'warning',
      '無法新增車牌',
      '請先填妥目前所有車牌號碼，再新增下一筆。',
      5000,
    )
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

function updatePlate(index: number, value: string) {
  if (formLocked.value) return

  const plates = [...(licensePlates.value.value ?? [])]
  plates[index] = {
    ...emptyLicensePlateEntry(),
    ...plates[index],
    plateNumber: value.toUpperCase(),
  }
  licensePlates.value.value = plates
}

// Auto-save
async function saveFn(data: VehicleForm, validateStep = false) {
  await $fetch(`/api/applications/${applicationId}/vehicle${validateStep ? '?validate=1' : ''}`, {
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
  await saveFn(formValues, true)
  navigateTo(`/apply/${applicationId}/outdoor`)
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="flex items-center gap-3 text-2xl font-bold text-gray-900">
          車輛申請
          <span
            class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="completionPercent >= 100 ? 'bg-success/10 text-success' : 'bg-secondary-100 text-secondary-700'"
          >
            {{ completionPercent }}%
          </span>
        </h1>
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
      <FormSection title="車輛進出需求" access-key="vehicle.demand" required>
        <fieldset>
          <legend class="text-sm font-medium text-gray-700">
            本次活動是否需要車輛進出園區？
          </legend>
          <div class="mt-3 flex flex-wrap gap-6">
            <label
              class="flex items-center gap-2 text-gray-700"
              :class="formLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'"
            >
              <input
                v-model="needsVehicleAccess.value.value"
                type="radio"
                name="needsVehicleAccess"
                :value="true"
                :disabled="formLocked"
                required
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm font-medium">是</span>
            </label>

            <label
              class="flex items-center gap-2 text-gray-700"
              :class="formLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'"
            >
              <input
                v-model="needsVehicleAccess.value.value"
                type="radio"
                name="needsVehicleAccess"
                :value="false"
                :disabled="formLocked"
                required
                class="border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm font-medium">否</span>
            </label>
          </div>
          <p v-if="needsVehicleAccess.errorMessage.value" class="mt-2 text-sm text-error">
            {{ needsVehicleAccess.errorMessage.value }}
          </p>
        </fieldset>
      </FormSection>

      <ConditionalField :visible="needsVehicleAccess.value.value === true">
        <!-- Vehicle Rules Checklist -->
        <FormSection
          title="車輛進場規範"
          access-key="vehicle.rules"
          :collapsible="false"
          description="以下項目需活動單位全部勾選確認"
        >
          <div class="space-y-3">
            <label
              v-for="item in vehicleRuleItems"
              :key="item.label"
              class="flex items-start gap-3 rounded-lg border border-gray-200 p-3 transition-colors hover:bg-gray-50"
            >
              <input
                v-model="item.field.value.value"
                type="checkbox"
                :disabled="formLocked"
                class="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span class="text-sm text-gray-700">
                {{ item.label }}
                <span class="text-error">*</span>
              </span>
            </label>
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
            <div class="grid gap-3 md:grid-cols-2">
              <FormField label="車輛負責人員" name="responsiblePerson" required>
                <input
                  v-model="responsiblePerson.value.value"
                  type="text"
                  :disabled="formLocked"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:cursor-not-allowed disabled:bg-gray-100"
                  placeholder="請輸入負責人員姓名"
                />
              </FormField>

              <FormField label="聯絡電話" name="contactPhone" required>
                <input
                  v-model="contactPhone.value.value"
                  type="tel"
                  :disabled="formLocked"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:cursor-not-allowed disabled:bg-gray-100"
                  placeholder="請輸入聯絡電話"
                />
              </FormField>
            </div>

            <div
              v-for="(plate, index) in (licensePlates.value.value ?? [])"
              :key="index"
              class="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]"
            >
              <FormField label="車牌號碼" :name="`licensePlates.${index}.plateNumber`" required>
                <input
                  :value="plate.plateNumber"
                  type="text"
                  :disabled="formLocked"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm uppercase tracking-wider focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:cursor-not-allowed disabled:bg-gray-100"
                  placeholder="例如：ABC-1234"
                  @input="updatePlate(index, ($event.target as HTMLInputElement).value)"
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
              :disabled="formLocked"
              @click="addPlate"
            >
              <LucidePlus class="h-4 w-4" />
              新增車牌號碼
            </button>
          </div>
        </FormSection>

        <FormSection title="注意事項" :collapsible="false" class="mt-6">
          <div class="-mt-1">
            <ol class="divide-y divide-neutral-100">
              <li
                v-for="(item, index) in vehicleNoticeItems"
                :key="index"
                class="flex items-start gap-3 py-4 first:pt-0 last:pb-0"
              >
                <span class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-700 ring-1 ring-inset ring-teal-100">
                  {{ index + 1 }}
                </span>
                <p class="min-w-0 flex-1 text-sm leading-6 text-neutral-700">
                  {{ item }}
                </p>
              </li>
            </ol>
          </div>
        </FormSection>
      </ConditionalField>

    </form>
  </div>
</template>
