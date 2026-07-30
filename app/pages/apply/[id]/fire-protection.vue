<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { fireProtectionSchema, type FireProtectionForm } from '~~/shared/schemas'
import { getVenueById } from '~~/shared/constants/venues'
import {
  calculateFireProtectionCompletionPercent,
  requiresFireProtectionTeam,
} from '~~/shared/utils/fire-protection-progress'
import type { FileInfo } from '~/components/form/FileUpload.vue'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()

const { data: existing } = await useFetch(`/api/applications/${applicationId}/fire-protection`)
const { data: basicInfo } = await useFetch(`/api/applications/${applicationId}/basic-info`)

const validationSchema = toTypedSchema(fireProtectionSchema)

const teamRoleDefinitions = [
  { key: 'commander', label: '隊長' },
  { key: 'viceCommander', label: '副隊長' },
  { key: 'reporterLeader', label: '通報班長' },
  { key: 'firefighterLeader', label: '滅火班長' },
  { key: 'guideLeader', label: '引導班長' },
] as const

type TeamRoleKey = typeof teamRoleDefinitions[number]['key']

interface DateRange {
  start?: string
  end?: string
}

interface VenueApplicationDates {
  venueId?: string
  venueName?: string
  activity?: DateRange
}

interface ActivityPeriodDisplay {
  key: string
  venueName: string
  periodNumber: number
  start: string
  end: string
  dayCount: number
}

function emptyTeamMember() {
  return { name: '', phone: '' }
}

const defaultValues: FireProtectionForm = {
  activityName: '',
  activityLocation: '',
  maxCapacity: undefined,
  constructionCompany: '',
  commander: emptyTeamMember(),
  viceCommander: emptyTeamMember(),
  reporterLeader: emptyTeamMember(),
  firefighterLeader: emptyTeamMember(),
  guideLeader: emptyTeamMember(),
  emergencyContact: emptyTeamMember(),
  hardwareManager: emptyTeamMember(),
  evacuationPlanFileId: '',
  fireExtinguisherPlacement: false,
  minFireExtinguishers: undefined,
  personnelDeploymentFileId: '',
  guideTeamConfirm: false,
}

function normalizeString(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function normalizeDateInput(value: unknown) {
  if (!value || typeof value !== 'string') return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''

  const year = parsed.getFullYear()
  const month = String(parsed.getMonth() + 1).padStart(2, '0')
  const date = String(parsed.getDate()).padStart(2, '0')
  return `${year}-${month}-${date}`
}

function normalizeNumber(value: unknown) {
  return value === '' || value === null ? undefined : value
}

function normalizeTeamMember(value: unknown) {
  const source = value as { name?: unknown; phone?: unknown } | null
  return {
    name: normalizeString(source?.name),
    phone: normalizeString(source?.phone),
  }
}

function normalizeFireProtectionValues(input: unknown): FireProtectionForm {
  const source = input as Partial<FireProtectionForm> | null

  return {
    ...defaultValues,
    ...(source ?? {}),
    activityName: normalizeString(source?.activityName),
    activityLocation: normalizeString(source?.activityLocation),
    maxCapacity: normalizeNumber(source?.maxCapacity) as number | undefined,
    constructionCompany: normalizeString(source?.constructionCompany),
    commander: normalizeTeamMember(source?.commander),
    viceCommander: normalizeTeamMember(source?.viceCommander),
    reporterLeader: normalizeTeamMember(source?.reporterLeader),
    firefighterLeader: normalizeTeamMember(source?.firefighterLeader),
    guideLeader: normalizeTeamMember(source?.guideLeader),
    emergencyContact: normalizeTeamMember(source?.emergencyContact),
    hardwareManager: normalizeTeamMember(source?.hardwareManager),
    evacuationPlanFileId: normalizeString(source?.evacuationPlanFileId),
    personnelDeploymentFileId: normalizeString(source?.personnelDeploymentFileId),
    fireExtinguisherPlacement: source?.fireExtinguisherPlacement === true,
    minFireExtinguishers: normalizeNumber(source?.minFireExtinguishers) as number | undefined,
    guideTeamConfirm: source?.guideTeamConfirm === true,
  }
}

const { handleSubmit, values } = useForm<FireProtectionForm>({
  validationSchema,
  initialValues: normalizeFireProtectionValues(existing.value),
})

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
const evacuationPlanFileId = useField<string>('evacuationPlanFileId')
const personnelDeploymentFileId = useField<string>('personnelDeploymentFileId')

const teamRoles = [
  { key: 'commander', label: '隊長', nameField: commanderName, phoneField: commanderPhone },
  { key: 'viceCommander', label: '副隊長', nameField: viceCommanderName, phoneField: viceCommanderPhone },
  { key: 'reporterLeader', label: '通報班長', nameField: reporterLeaderName, phoneField: reporterLeaderPhone },
  { key: 'firefighterLeader', label: '滅火班長', nameField: firefighterLeaderName, phoneField: firefighterLeaderPhone },
  { key: 'guideLeader', label: '引導班長', nameField: guideLeaderName, phoneField: guideLeaderPhone },
] as const

function getBasicInfoRecord() {
  return (basicInfo.value as Record<string, unknown> | null) ?? {}
}

function getVenueName(venueId: string) {
  return getVenueById(venueId)?.name || venueId
}

const displayActivityName = computed(() => {
  const info = getBasicInfoRecord()
  return normalizeString(info.activityName) || normalizeString(values.activityName) || '-'
})

const displayActivityLocation = computed(() => {
  const info = getBasicInfoRecord()
  const venueNames = Array.isArray(info.venueNames) ? info.venueNames.map(normalizeString).filter(Boolean) : []
  if (venueNames.length > 0) return venueNames.join('、')

  const venueIds = Array.isArray(info.venueIds) ? info.venueIds.map(normalizeString).filter(Boolean) : []
  if (venueIds.length > 0) return venueIds.map(getVenueName).join('、')

  return normalizeString(info.activityLocation) || normalizeString(values.activityLocation) || '-'
})

const displayVenueNames = computed(() => {
  return displayActivityLocation.value === '-'
    ? []
    : displayActivityLocation.value.split('、').filter(Boolean)
})

function parseDate(value: string) {
  const normalized = normalizeDateInput(value)
  if (!normalized) return null

  const [year, month, day] = normalized.split('-').map(Number)
  if (!year || !month || !day) return null

  const parsed = new Date(year, month - 1, day)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function getDayCount(startValue: string, endValue: string) {
  const start = parseDate(startValue)
  const end = parseDate(endValue)
  if (!start || !end) return 0

  const dayCount = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1
  return Math.max(dayCount, 0)
}

function formatDateRange(start: string, end: string) {
  if (start && end) return `${start} ~ ${end}`
  if (start) return `${start} ~`
  if (end) return `~ ${end}`
  return '-'
}

const activityPeriods = computed<ActivityPeriodDisplay[]>(() => {
  const info = getBasicInfoRecord()
  const venueDates = Array.isArray(info.venueApplicationDates)
    ? info.venueApplicationDates as VenueApplicationDates[]
    : []
  const venuePeriodCounts = new Map<string, number>()

  const periods = venueDates
    .map((item, index) => {
      const start = normalizeDateInput(item.activity?.start)
      const end = normalizeDateInput(item.activity?.end)
      if (!start && !end) return null

      const venueId = normalizeString(item.venueId)
      const venueName = normalizeString(item.venueName) || (venueId ? getVenueName(venueId) : '')
      const venueKey = venueId || venueName || `venue-${index}`
      const periodNumber = (venuePeriodCounts.get(venueKey) ?? 0) + 1
      venuePeriodCounts.set(venueKey, periodNumber)

      return {
        key: `${venueId || 'venue'}-${index}-${start}-${end}`,
        venueName: venueName || `場地 ${index + 1}`,
        periodNumber,
        start,
        end,
        dayCount: getDayCount(start, end),
      }
    })
    .filter((item): item is ActivityPeriodDisplay => item != null)

  if (periods.length > 0) return periods

  const start = normalizeDateInput(info.activityStartDate)
  const end = normalizeDateInput(info.activityEndDate)
  if (!start && !end) return []

  return [{
    key: `legacy-${start}-${end}`,
    venueName: displayActivityLocation.value,
    periodNumber: 1,
    start,
    end,
    dayCount: getDayCount(start, end),
  }]
})

const maxActivityDayCount = computed(() => {
  return Math.max(0, ...activityPeriods.value.map(period => period.dayCount))
})

const requiresFireTeam = computed(() => {
  return requiresFireProtectionTeam(getBasicInfoRecord())
})

const activityStatusTitle = computed(() => {
  if (requiresFireTeam.value) {
    return `活動時段最長連續 ${maxActivityDayCount.value} 天`
  }
  if (activityPeriods.value.length > 0) {
    return `活動期間未連續超過 7 天`
  }
  return '請先確認基本資料的活動期間'
})

const activityStatusMessage = computed(() => {
  return requiresFireTeam.value
    ? '需填寫消防編組人員，並上傳兩份檔案。'
    : '不需填寫消防編組人員，僅需上傳一份檔案。'
})

watchEffect(() => {
  const info = basicInfo.value as Record<string, unknown> | null
  if (!info) return

  const activityName = normalizeString(info.activityName)
  if (activityName) values.activityName = activityName

  const venueIds = Array.isArray(info.venueIds) ? info.venueIds as string[] : []
  const venueNames = Array.isArray(info.venueNames) ? info.venueNames.map(normalizeString).filter(Boolean) : []
  if (venueNames.length > 0) {
    values.activityLocation = venueNames.join('、')
  } else if (venueIds.length > 0) {
    values.activityLocation = venueIds.map(getVenueName).join('、')
  }
})

function cleanTeamMember(value: unknown) {
  const member = normalizeTeamMember(value)
  return {
    name: member.name.trim(),
    phone: member.phone.trim(),
  }
}

function cleanFireProtectionPayload(data: FireProtectionForm): FireProtectionForm {
  return {
    activityName: displayActivityName.value === '-' ? '' : displayActivityName.value.trim(),
    activityLocation: displayActivityLocation.value === '-' ? '' : displayActivityLocation.value.trim(),
    maxCapacity: normalizeNumber(data.maxCapacity) as number | undefined,
    constructionCompany: normalizeString(data.constructionCompany).trim(),
    commander: cleanTeamMember(data.commander),
    viceCommander: cleanTeamMember(data.viceCommander),
    reporterLeader: cleanTeamMember(data.reporterLeader),
    firefighterLeader: cleanTeamMember(data.firefighterLeader),
    guideLeader: cleanTeamMember(data.guideLeader),
    emergencyContact: cleanTeamMember(data.emergencyContact),
    hardwareManager: cleanTeamMember(data.hardwareManager),
    evacuationPlanFileId: normalizeString(data.evacuationPlanFileId),
    personnelDeploymentFileId: requiresFireTeam.value ? normalizeString(data.personnelDeploymentFileId) : '',
    fireExtinguisherPlacement: data.fireExtinguisherPlacement === true,
    minFireExtinguishers: normalizeNumber(data.minFireExtinguishers) as number | undefined,
    guideTeamConfirm: requiresFireTeam.value ? data.guideTeamConfirm === true : false,
  }
}

const fireProtectionProgressData = computed(() => ({
  evacuationPlanFileId: values.evacuationPlanFileId,
  personnelDeploymentFileId: values.personnelDeploymentFileId,
  commander: { ...values.commander },
  viceCommander: { ...values.viceCommander },
  reporterLeader: { ...values.reporterLeader },
  firefighterLeader: { ...values.firefighterLeader },
  guideLeader: { ...values.guideLeader },
}))

const liveStepperProgress = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${applicationId}`,
  () => ({}),
)

watch(
  fireProtectionProgressData,
  (fireProtectionData) => {
    liveStepperProgress.value = {
      ...liveStepperProgress.value,
      'fire-protection': fireProtectionData,
    }
  },
  { deep: true, immediate: true },
)

const completionPercent = computed(() =>
  calculateFireProtectionCompletionPercent(
    fireProtectionProgressData.value,
    requiresFireTeam.value,
  ),
)

function getValidationMessages(data: FireProtectionForm) {
  const payload = cleanFireProtectionPayload(data)
  const messages: string[] = []

  if (!payload.evacuationPlanFileId) {
    messages.push('請上傳消防防護計畫檔案。')
  }

  if (requiresFireTeam.value) {
    if (!payload.personnelDeploymentFileId) {
      messages.push('請上傳消防編組人員配置圖。')
    }

    const missingRoles = teamRoleDefinitions
      .map((role) => {
        const member = payload[role.key as TeamRoleKey]
        const missing: string[] = []
        if (!member.name) missing.push('姓名')
        if (!member.phone) missing.push('手機號碼')
        return missing.length > 0 ? `${role.label}${missing.join('、')}` : ''
      })
      .filter(Boolean)

    if (missingRoles.length > 0) {
      messages.push(`消防編組人員請補齊：${missingRoles.join('、')}。`)
    }
  }

  return [...new Set(messages)]
}

function showRequiredNotification(messages: string[]) {
  if (messages.length === 0) return

  notificationStore.add(
    'warning',
    '消防防護資料尚未完成',
    ['請補齊以下項目：', ...messages].join('\n'),
    9000,
  )
}

function getFriendlyValidationMessage(message: string) {
  const trimmed = message.trim()
  if (!trimmed) return ''
  if (/expected|received|required|invalid|nan/i.test(trimmed)) {
    return '部分欄位格式不正確，請確認必填欄位已填寫完整。'
  }
  return /[。！？.!?]$/.test(trimmed) ? trimmed : `${trimmed}。`
}

function getApiValidationMessages(error: any) {
  const errors = error?.data?.errors
  if (!errors || typeof errors !== 'object') return ['資料暫時無法儲存，請稍後再試。']

  const messages = Object.values(errors)
    .flatMap((item) => Array.isArray(item) ? item : [item])
    .filter((item): item is string => typeof item === 'string' && item.length > 0)
    .map(getFriendlyValidationMessage)

  return [...new Set(messages.length > 0 ? messages : ['資料暫時無法儲存，請確認欄位後再試。'])]
}

async function resolveFileInfo(file: FileInfo) {
  if (!file.id) return file
  const metadata = await $fetch<FileInfo & { filename?: string }>(`/api/files/${file.id}`)
  return {
    ...file,
    ...metadata,
    name: metadata.name ?? metadata.filename ?? file.name,
  }
}

async function openPdfPreview(file: FileInfo) {
  try {
    const previewFile = await resolveFileInfo(file)
    if (previewFile.mimeType !== 'application/pdf' && !previewFile.name.toLowerCase().endsWith('.pdf')) {
      notificationStore.add('warning', '無法預覽', '目前僅支援 PDF 檔案預覽。', 5000)
      return
    }
    if (!previewFile.url) {
      notificationStore.add('warning', '無法預覽', '找不到可預覽的檔案連結。', 5000)
      return
    }
    window.open(previewFile.url, '_blank', 'noopener,noreferrer')
  } catch (error: any) {
    notificationStore.add('error', '無法預覽', error?.data?.message || '取得檔案資訊失敗。', 5000)
  }
}

async function downloadUploadedFile(file: FileInfo) {
  try {
    const targetFile = await resolveFileInfo(file)
    const downloadUrl = targetFile.downloadUrl ?? targetFile.url
    if (!downloadUrl) {
      notificationStore.add('warning', '無法下載', '找不到可下載的檔案連結。', 5000)
      return
    }
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = targetFile.name
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    link.remove()
  } catch (error: any) {
    notificationStore.add('error', '無法下載', error?.data?.message || '取得檔案資訊失敗。', 5000)
  }
}

async function saveFn(data: FireProtectionForm) {
  await $fetch(`/api/applications/${applicationId}/fire-protection`, {
    method: 'PUT',
    body: cleanFireProtectionPayload(data),
  })
}

const { isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as FireProtectionForm),
  saveFn,
})

const onSubmit = handleSubmit(
  async (formValues) => {
    const messages = getValidationMessages(formValues)
    if (messages.length > 0) {
      showRequiredNotification(messages)
      return
    }

    try {
      await saveFn(formValues)
      await navigateTo(`/apply/${applicationId}/fire-isolation`)
    } catch (error) {
      console.error('[fire-protection] submit failed:', error)
      showRequiredNotification(getApiValidationMessages(error))
    }
  },
  ({ errors }) => {
    const messages = Object.values(errors)
      .filter((message): message is string => Boolean(message))
      .map(getFriendlyValidationMessage)
    showRequiredNotification([...new Set(messages)])
  },
)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="flex items-center gap-3 text-2xl font-bold text-gray-900">
          消防防護計畫
          <span
            class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="completionPercent >= 100 ? 'bg-success/10 text-success' : 'bg-secondary-100 text-secondary-700'"
          >
            {{ completionPercent }}%
          </span>
        </h1>
        <p class="mt-1 text-sm text-gray-500">依活動期間上傳消防文件與編組資料。</p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="isSaving" class="text-xs text-gray-400">儲存中...</span>
        <span v-else-if="lastSavedAt" class="text-xs text-gray-400">已自動儲存</span>
        <button
          type="button"
          class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
          :disabled="isSaving"
          @click="saveNow"
        >
          儲存
        </button>
      </div>
    </div>

    <form class="space-y-6" @submit.prevent="onSubmit">
      <FormSection title="活動內容" :collapsible="false">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div class="rounded-lg bg-gray-50 p-4">
            <p class="text-xs font-medium text-gray-500">活動名稱</p>
            <p class="mt-1 text-sm font-semibold text-gray-900">{{ displayActivityName }}</p>
          </div>

          <div class="rounded-lg bg-gray-50 p-4">
            <p class="text-xs font-medium text-gray-500">活動地點</p>
            <div v-if="displayVenueNames.length" class="mt-2 flex flex-wrap gap-2">
              <span
                v-for="venueName in displayVenueNames"
                :key="venueName"
                class="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700"
              >
                {{ venueName }}
              </span>
            </div>
            <p v-else class="mt-1 text-sm font-semibold text-gray-900">-</p>
          </div>

          <div class="rounded-lg bg-gray-50 p-4 sm:col-span-2">
            <p class="text-xs font-medium text-gray-500">活動期間</p>
            <div v-if="activityPeriods.length" class="mt-3 space-y-2">
              <div
                v-for="period in activityPeriods"
                :key="period.key"
                class="rounded-md bg-white p-3"
              >
                <p class="text-xs font-medium text-gray-500">
                  {{ period.venueName }}{{ activityPeriods.length > 1 ? ` / 時段 ${period.periodNumber}` : '' }}
                </p>
                <p class="mt-1 font-medium text-gray-900">
                  {{ formatDateRange(period.start, period.end) }}
                  <span v-if="period.dayCount > 0" class="ml-2 text-xs text-gray-500">連續 {{ period.dayCount }} 天</span>
                </p>
              </div>
            </div>
            <p v-else class="mt-1 text-sm font-semibold text-gray-900">-</p>
          </div>

          <div
            class="rounded-lg border px-4 py-3 sm:col-span-2"
            :class="requiresFireTeam ? 'border-amber-200 bg-amber-50' : 'border-teal-200 bg-teal-50'"
          >
            <p class="text-sm font-medium" :class="requiresFireTeam ? 'text-amber-800' : 'text-teal-800'">
              {{ activityStatusTitle }}
            </p>
            <p class="mt-1 text-xs" :class="requiresFireTeam ? 'text-amber-700' : 'text-teal-700'">
              {{ activityStatusMessage }}
            </p>
          </div>
        </div>
      </FormSection>

      <FormSection title="消防文件上傳" :collapsible="false">
        <FormField label="消防防護計畫檔案" name="evacuationPlanFileId" access-key="fire-protection.evacuation-plan" required>
          <FileUpload
            v-model="evacuationPlanFileId.value.value"
            :application-id="applicationId"
            accept=".pdf,.jpg,.jpeg,.png"
            :max-size="10 * 1024 * 1024"
            label="上傳消防防護計畫檔案"
            @preview="openPdfPreview"
            @download="downloadUploadedFile"
          />
        </FormField>

        <FormField
          v-if="requiresFireTeam"
          access-key="fire-protection.personnel-deployment"
          label="消防編組人員配置圖"
          name="personnelDeploymentFileId"
          required
        >
          <FileUpload
            v-model="personnelDeploymentFileId.value.value"
            :application-id="applicationId"
            accept=".pdf,.jpg,.jpeg,.png"
            :max-size="10 * 1024 * 1024"
            label="上傳消防編組人員配置圖"
            @preview="openPdfPreview"
            @download="downloadUploadedFile"
          />
        </FormField>
      </FormSection>

      <FormSection
        v-if="requiresFireTeam"
        title="消防編組人員"
        access-key="fire-protection.fire-team"
        description="活動期間連續超過 7 天，以下消防編組人員皆為必填。"
        :collapsible="false"
      >
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-gray-200">
                <th class="w-32 px-3 py-2 text-left font-medium text-gray-600">職位</th>
                <th class="min-w-40 px-3 py-2 text-left font-medium text-gray-600">姓名 <span class="text-error">*</span></th>
                <th class="min-w-44 px-3 py-2 text-left font-medium text-gray-600">手機號碼 <span class="text-error">*</span></th>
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
                  />
                </td>
                <td class="px-3 py-2">
                  <input
                    v-model="role.phoneField.value.value"
                    type="tel"
                    class="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </FormSection>

    </form>
  </div>
</template>
