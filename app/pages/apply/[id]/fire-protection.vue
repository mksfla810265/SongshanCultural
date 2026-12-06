<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { fireProtectionSchema, type FireProtectionForm } from '~~/shared/schemas'
import { getVenueById } from '~~/shared/constants/venues'
import {
  calculateFireProtectionCompletionPercent,
  isFireProtectionPlanExempt,
} from '~~/shared/utils/fire-protection-progress'
import type { FileInfo } from '~/components/form/FileUpload.vue'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()

const { data: existing } = await useFetch(`/api/applications/${applicationId}/fire-protection`)
const { data: basicInfo } = await useFetch(`/api/applications/${applicationId}/basic-info`)

const validationSchema = toTypedSchema(fireProtectionSchema)

interface DateRange {
  start: string
  end: string
}

interface VenueApplicationDates {
  venueId?: string
  venueName?: string
  moveIn?: Partial<DateRange> | null
  activity?: Partial<DateRange> | null
  moveOut?: Partial<DateRange> | null
}

interface VenuePeriodDisplay {
  key: string
  venueName: string
  periodNumber: number
  moveIn: DateRange
  activity: DateRange
  moveOut: DateRange
  dayCount: number
}

const defaultValues: FireProtectionForm = {
  activityName: '',
  activityLocation: '',
  evacuationPlanFileId: '',
  fireExtinguisherPlacement: false,
  minFireExtinguishers: undefined,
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

function normalizeFireProtectionValues(input: unknown): FireProtectionForm {
  const source = input as Partial<FireProtectionForm> | null

  return {
    ...defaultValues,
    activityName: normalizeString(source?.activityName),
    activityLocation: normalizeString(source?.activityLocation),
    evacuationPlanFileId: normalizeString(source?.evacuationPlanFileId),
    fireExtinguisherPlacement: source?.fireExtinguisherPlacement === true,
    minFireExtinguishers: normalizeNumber(source?.minFireExtinguishers) as number | undefined,
  }
}

const { handleSubmit, values } = useForm<FireProtectionForm>({
  validationSchema,
  initialValues: normalizeFireProtectionValues(existing.value),
})

const evacuationPlanFileId = useField<string>('evacuationPlanFileId')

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

function normalizeDateRange(start: unknown, end: unknown): DateRange {
  return { start: normalizeDateInput(start), end: normalizeDateInput(end) }
}

function formatDateRange({ start, end }: DateRange) {
  if (start && end) return `${start} ~ ${end}`
  if (start) return `${start} ~`
  if (end) return `~ ${end}`
  return '-'
}

const usagePeriods = computed<VenuePeriodDisplay[]>(() => {
  const info = getBasicInfoRecord()
  const venueDates = Array.isArray(info.venueApplicationDates)
    ? info.venueApplicationDates as (VenueApplicationDates | null)[]
    : []
  const venuePeriodCounts = new Map<string, number>()

  const periods = venueDates
    .map((item, index) => {
      if (!item) return null

      const ranges = {
        moveIn: normalizeDateRange(item.moveIn?.start, item.moveIn?.end),
        activity: normalizeDateRange(item.activity?.start, item.activity?.end),
        moveOut: normalizeDateRange(item.moveOut?.start, item.moveOut?.end),
      }
      if (!Object.values(ranges).some(({ start, end }) => start || end)) return null

      const venueId = normalizeString(item.venueId)
      const venueName = normalizeString(item.venueName) || (venueId ? getVenueName(venueId) : '')
      const venueKey = venueId || venueName || `venue-${index}`
      const periodNumber = (venuePeriodCounts.get(venueKey) ?? 0) + 1
      venuePeriodCounts.set(venueKey, periodNumber)

      return {
        key: `${venueKey}-${index}`,
        venueName: venueName || `場地 ${index + 1}`,
        periodNumber,
        ...ranges,
        dayCount: getDayCount(ranges.activity.start, ranges.activity.end),
      }
    })
    .filter((item): item is VenuePeriodDisplay => item != null)

  if (periods.length > 0) return periods

  const ranges = {
    moveIn: normalizeDateRange(info.moveInStartDate, info.moveInEndDate),
    activity: normalizeDateRange(info.activityStartDate, info.activityEndDate),
    moveOut: normalizeDateRange(info.moveOutStartDate, info.moveOutEndDate),
  }
  if (!Object.values(ranges).some(({ start, end }) => start || end)) return []

  return [{
    key: 'legacy',
    venueName: displayActivityLocation.value,
    periodNumber: 1,
    ...ranges,
    dayCount: getDayCount(ranges.activity.start, ranges.activity.end),
  }]
})

const fireProtectionPlanExempt = computed(() =>
  isFireProtectionPlanExempt(getBasicInfoRecord()),
)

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

function cleanFireProtectionPayload(data: FireProtectionForm): FireProtectionForm {
  return {
    activityName: displayActivityName.value === '-' ? '' : displayActivityName.value.trim(),
    activityLocation: displayActivityLocation.value === '-' ? '' : displayActivityLocation.value.trim(),
    evacuationPlanFileId: normalizeString(data.evacuationPlanFileId),
    fireExtinguisherPlacement: data.fireExtinguisherPlacement === true,
    minFireExtinguishers: normalizeNumber(data.minFireExtinguishers) as number | undefined,
  }
}

const fireProtectionProgressData = computed(() => ({
  evacuationPlanFileId: values.evacuationPlanFileId,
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
    fireProtectionPlanExempt.value,
  ),
)

function getValidationMessages(data: FireProtectionForm) {
  const payload = cleanFireProtectionPayload(data)
  const messages: string[] = []

  if (!fireProtectionPlanExempt.value && !payload.evacuationPlanFileId) {
    messages.push('請上傳消防防護計畫檔案。')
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

async function saveFn(data: FireProtectionForm, validateStep = false) {
  await $fetch(`/api/applications/${applicationId}/fire-protection${validateStep ? '?validate=1' : ''}`, {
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
      await saveFn(formValues, true)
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
        <p class="mt-1 text-sm text-gray-500">
          {{ fireProtectionPlanExempt ? '所有場地活動期間皆未滿七日，不須上傳消防防護計畫檔案。' : '請上傳活動的消防防護計畫檔案。' }}
        </p>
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
            <p class="text-xs font-medium text-gray-500">使用時段</p>
            <div v-if="usagePeriods.length" class="mt-3 space-y-2">
              <div
                v-for="period in usagePeriods"
                :key="period.key"
                class="@container rounded-md bg-white p-3"
              >
                <p class="text-xs font-medium text-gray-500">
                  {{ period.venueName }}{{ usagePeriods.length > 1 ? ` / 時段 ${period.periodNumber}` : '' }}
                </p>
                <dl class="mt-2 grid grid-cols-1 gap-3 @min-[34rem]:grid-cols-3">
                  <div>
                    <dt class="text-xs text-gray-500">進場</dt>
                    <dd class="mt-1 text-sm font-medium tabular-nums text-gray-900">{{ formatDateRange(period.moveIn) }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-gray-500">活動 ( 連續 {{ period.dayCount }} 天 )</dt>
                    <dd class="mt-1 text-sm font-medium tabular-nums text-gray-900">{{ formatDateRange(period.activity) }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-gray-500">撤場</dt>
                    <dd class="mt-1 text-sm font-medium tabular-nums text-gray-900">{{ formatDateRange(period.moveOut) }}</dd>
                  </div>
                </dl>
              </div>
            </div>
            <p v-else class="mt-1 text-sm font-semibold text-gray-900">-</p>
          </div>

        </div>
      </FormSection>

      <FormSection title="消防文件上傳" :collapsible="false">
        <div
          v-if="fireProtectionPlanExempt"
          class="flex items-start gap-3 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-teal-800"
          role="status"
        >
          <LucideCircleCheck class="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p class="text-sm font-semibold">本申請案所有場地活動期間皆未滿七日，無需上傳相關文件</p>
          </div>
        </div>

        <FormField v-else label="消防防護計畫檔案" name="evacuationPlanFileId" access-key="fire-protection.evacuation-plan" required>
          <template #action>
            <a
              href="https://docs.google.com/document/d/1n1U7G1ZlYActw8Wppjc7-qRmSK9ZTwTz/edit?usp=drive_link&amp;ouid=102839767151823011358&amp;rtpof=true&amp;sd=true"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-teal-700 underline decoration-teal-300 underline-offset-4 transition-colors hover:text-teal-800 hover:decoration-teal-500"
            >
              <LucideDownload class="h-4 w-4" />
              下載〈消防防護計畫範本〉
            </a>
          </template>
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

      </FormSection>

    </form>
  </div>
</template>
