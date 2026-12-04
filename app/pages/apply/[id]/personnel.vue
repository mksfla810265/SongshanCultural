<script setup lang="ts">
import { useForm, useFieldArray } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { personnelSchema, type PersonnelForm, type PersonnelEntry } from '~~/shared/schemas'
import { calculatePersonnelCompletionPercent } from '~~/shared/utils/personnel-progress'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()
const editState = useApplicationEditState(applicationId)
const formLocked = computed(() => editState.isSectionLocked('personnel'))

const { data: existing } = await useFetch(`/api/applications/${applicationId}/personnel`)

const validationSchema = toTypedSchema(personnelSchema)

function emptyPersonnelEntry(): PersonnelEntry {
  return { name: '', phone: '', responsibility: '' }
}

function normalizePersonnelPhone(value: string) {
  return value.replace(/\D/g, '').slice(0, 10)
}

function normalizePersonnelValues(input: unknown): PersonnelForm {
  const personnel = Array.isArray((input as PersonnelForm | null)?.personnel)
    ? (input as PersonnelForm).personnel
    : []

  const normalized = personnel.map((entry) => ({
    name: entry?.name ?? '',
    phone: normalizePersonnelPhone(entry?.phone ?? ''),
    responsibility: entry?.responsibility ?? '',
  }))

  return {
    personnel: normalized.length > 0 ? normalized : [emptyPersonnelEntry()],
  }
}

const { handleSubmit, values } = useForm<PersonnelForm>({
  validationSchema,
  initialValues: normalizePersonnelValues(existing.value),
})

const { fields, push, remove } = useFieldArray<PersonnelEntry>('personnel')

const liveStepperProgress = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${applicationId}`,
  () => ({}),
)

watch(
  () => ({
    personnel: (values.personnel ?? []).map(entry => ({
      name: entry?.name ?? '',
      phone: entry?.phone ?? '',
      responsibility: entry?.responsibility ?? '',
    })),
  }),
  (personnelData) => {
    liveStepperProgress.value = {
      ...liveStepperProgress.value,
      personnel: personnelData,
    }
  },
  { deep: true, immediate: true },
)

const canAddRow = computed(() => {
  const personnel = values.personnel ?? []
  const latest = personnel[personnel.length - 1]
  return Boolean(
    latest?.name?.trim()
    && normalizePersonnelPhone(latest?.phone ?? '').length === 10
    && latest?.responsibility?.trim(),
  )
})

function addRow() {
  if (formLocked.value) return

  if (!canAddRow.value) {
    showPersonnelRequiredNotification(['請先完成目前人員的姓名、聯絡電話與負責項目，再新增下一組。'])
    return
  }

  push(emptyPersonnelEntry())
}

function removeRow(index: number) {
  if (formLocked.value) return

  if (fields.value.length > 1) {
    remove(index)
  }
}

function onPersonnelPhoneInput(index: number, event: Event) {
  const input = event.target as HTMLInputElement
  const phone = normalizePersonnelPhone(input.value)
  input.value = phone

  const entry = fields.value[index]?.value
  if (entry) {
    entry.phone = phone
  }
}

// Auto-save
function cleanPersonnelPayload(data: PersonnelForm): PersonnelForm {
  return {
    personnel: (data.personnel ?? []).map((entry) => ({
      name: entry.name?.trim() ?? '',
      phone: normalizePersonnelPhone(entry.phone ?? ''),
      responsibility: entry.responsibility?.trim() ?? '',
    })),
  }
}

function getPersonnelValidationMessages(data: PersonnelForm) {
  const entries = data.personnel ?? []
  if (entries.length === 0) {
    return ['請至少填寫一組人員資料。']
  }

  const messages: string[] = []
  entries.forEach((entry, index) => {
    const row = index + 1
    if (!entry.name?.trim()) messages.push(`第 ${row} 筆請填寫姓名。`)
    if (!entry.phone?.trim()) messages.push(`第 ${row} 筆請填寫聯絡電話。`)
    else if (normalizePersonnelPhone(entry.phone).length !== 10) messages.push(`第 ${row} 筆手機號碼需為 10 碼。`)
    if (!entry.responsibility?.trim()) messages.push(`第 ${row} 筆請填寫負責項目。`)
  })

  return messages
}

function showPersonnelRequiredNotification(messages: string[]) {
  if (messages.length === 0) return
  notificationStore.add(
    'warning',
    '請完成必填項目',
    messages.join('\n'),
    7000,
  )
}

function getApiValidationMessages(error: any) {
  const errors = error?.data?.errors
  if (!errors || typeof errors !== 'object') return ['儲存失敗，請稍後再試。']

  return Object.values(errors)
    .flatMap((item) => Array.isArray(item) ? item : [item])
    .filter((item): item is string => typeof item === 'string' && item.length > 0)
}

async function saveFn(data: PersonnelForm, validateStep = false) {
  await $fetch(`/api/applications/${applicationId}/personnel${validateStep ? '?validate=1' : ''}`, {
    method: 'PUT',
    body: cleanPersonnelPayload(data),
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as PersonnelForm),
  saveFn,
})

const completionPercent = computed(() =>
  calculatePersonnelCompletionPercent(values),
)

const personnelNoticeItems = [
  '本表提列之負責人員方可申請使用期間門禁開關；每日開關門原則僅以一次為限，期間人員出入由申請單位自行控管。',
  '場地門禁「開啟」流程：於申請時段由提列之負責人撥打公務手機，或向園區任何保全哨員進行通報，負責人至場地與保全人員核對身分後，門禁於負責人可視範圍內解除上鎖，開放場地供申請單位使用。',
  '場地門禁「關閉」流程：於申請時段由提列之負責人撥打公務手機，或向園區任何保全哨員進行通報，保全人員抵達現場並與負責人核對身分，由負責人檢點場地電力、空調及門窗均已關閉，待確認門禁上鎖無誤後方可離去。',
  '申請期間，本表提列之負責人員可至車道入口哨亭處填寫「臨時卸貨車輛申請表單」進行臨時卸貨作業。',
  '活動期間如欲調整名單，請另行通知維運承辦人協助。',
]

// Navigation
const onSubmit = handleSubmit(
  async (formValues) => {
    const messages = getPersonnelValidationMessages(formValues)
    if (messages.length > 0) {
      showPersonnelRequiredNotification(messages)
      return
    }

    try {
      await saveFn(formValues, true)
      await navigateTo(`/apply/${applicationId}/insurance`)
    } catch (error) {
      console.error('[personnel] submit failed:', error)
      showPersonnelRequiredNotification(getApiValidationMessages(error))
    }
  },
  ({ errors }) => {
    showPersonnelRequiredNotification(Object.values(errors).filter((message): message is string => Boolean(message)))
  },
)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="flex items-center gap-3 text-2xl font-bold text-gray-900">
          場地使用負責人員
          <span
            class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="completionPercent >= 100 ? 'bg-success/10 text-success' : 'bg-secondary-100 text-secondary-700'"
          >
            {{ completionPercent }}%
          </span>
        </h1>
        <p class="mt-1 text-sm text-gray-500">請填寫場地使用期間之負責人員資料</p>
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
      <!-- Personnel Table -->
      <FormSection title="負責人員名單" access-key="personnel.responsible-list" :collapsible="false">
        <div class="space-y-4">
          <!-- Table header -->
          <div class="hidden sm:grid sm:grid-cols-[1fr_1fr_1.5fr_auto] gap-3 text-sm font-medium text-gray-600 px-1">
            <span>姓名(中文全名) <span class="text-error">*</span></span>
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

            <FormField
              :label="''"
              :name="`personnel[${index}].phone`"
              :error-text="field.value.phone && field.value.phone.length < 10 ? '不符合格式，必須為十碼數字' : ''"
            >
              <input
                v-model="field.value.phone"
                type="tel"
                inputmode="numeric"
                maxlength="10"
                pattern="[0-9]{10}"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="手機號碼"
                @input="onPersonnelPhoneInput(index, $event)"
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
                :disabled="formLocked || fields.length <= 1"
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
            :class="{ 'cursor-not-allowed opacity-50': formLocked || !canAddRow }"
            :disabled="formLocked || !canAddRow"
            @click="addRow"
          >
            <LucidePlus class="h-4 w-4" />
            新增人員
          </button>
        </div>
      </FormSection>

      <!-- Instructions -->
      <FormSection title="注意事項" :collapsible="false">
        <div class="-mt-1">
          <ol class="divide-y divide-neutral-100">
            <li
              v-for="(item, index) in personnelNoticeItems"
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

    </form>
  </div>
</template>
