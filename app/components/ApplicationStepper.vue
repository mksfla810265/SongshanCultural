<script setup lang="ts">
import type { ZodObject, ZodRawShape, ZodTypeAny } from 'zod'
import { FORM_STEPS } from '~~/shared/constants/form-steps'
import {
  activityFlowSchema,
  basicInfoSchema,
  electricitySchema,
  fireIsolationSchema,
  fireProtectionSchema,
  inspectionSchema,
  insuranceSchema,
  outdoorSchema,
  personnelSchema,
  vehicleSchema,
  venueLayoutSchema,
} from '~~/shared/schemas'
import { calculateActivityFlowCompletionPercent } from '~~/shared/utils/activity-flow-progress'
import { calculateBasicInfoCompletionPercent } from '~~/shared/utils/basic-info-progress'
import { calculateElectricityCompletionPercent } from '~~/shared/utils/electricity-progress'
import { calculateFireIsolationCompletionPercent } from '~~/shared/utils/fire-isolation-progress'
import {
  calculateFireProtectionCompletionPercent,
  isFireProtectionPlanExempt,
} from '~~/shared/utils/fire-protection-progress'
import { calculateInspectionCompletionPercent } from '~~/shared/utils/inspection-progress'
import { calculateInsuranceCompletionPercent } from '~~/shared/utils/insurance-progress'
import { calculateOutdoorCompletionPercent } from '~~/shared/utils/outdoor-progress'
import { calculatePersonnelCompletionPercent } from '~~/shared/utils/personnel-progress'
import { calculateVehicleCompletionPercent } from '~~/shared/utils/vehicle-progress'
import { calculateVenueLayoutCompletionPercent } from '~~/shared/utils/venue-layout-progress'

const props = defineProps<{
  applicationId: string
}>()

interface ElectricityVenueCapability {
  hasLargeAmericanQuickConnector?: boolean
  hasWallOutlet?: boolean
  supplies?: Array<{
    type?: string
    connector?: string | null
  }>
}

interface ElectricityVenueCapabilitiesResponse {
  venues?: ElectricityVenueCapability[]
}

interface CoordinationMeetingSummaryResponse {
  meetings?: Array<{
    status?: 'awaiting_signature' | 'completed' | string
  }>
}

interface ViolationSummaryRecord {
  id?: string | number
}

const route = useRoute()
const notificationStore = useNotificationStore()
const editState = useApplicationEditState(() => props.applicationId)
const {
  isRulesAcknowledgementComplete,
  rulesAcknowledgementData,
  hasIncompleteRules,
  ruleAcknowledgementTitle,
  ruleAcknowledgementMessage,
} = useRulesNavigationGuard(props.applicationId)

const progressSchemas = {
  'basic-info': basicInfoSchema,
  'venue-layout': venueLayoutSchema,
  personnel: personnelSchema,
  insurance: insuranceSchema,
  'activity-flow': activityFlowSchema,
  electricity: electricitySchema,
  'fire-protection': fireProtectionSchema,
  'fire-isolation': fireIsolationSchema,
  vehicle: vehicleSchema,
  outdoor: outdoorSchema,
  inspection: inspectionSchema,
} as Record<string, ZodObject<ZodRawShape>>

const progressStepKeys = new Set<string>(Object.keys(progressSchemas))

const { data: progressPayload } = useAsyncData(
  `application-stepper-progress-${props.applicationId}`,
  async () => {
    const [sectionEntries, venueCapabilities, coordinationMeeting, violations] = await Promise.all([
      Promise.all(
        Object.keys(progressSchemas).map(async (key) => {
          try {
            const sectionData = await $fetch<Record<string, unknown>>(`/api/applications/${props.applicationId}/${key}`)
            return [key, sectionData ?? {}] as const
          } catch {
            return [key, {}] as const
          }
        }),
      ),
      $fetch<ElectricityVenueCapabilitiesResponse>(
        `/api/applications/${props.applicationId}/venue-power-supplies`,
      ).catch(() => ({ venues: [] })),
      $fetch<CoordinationMeetingSummaryResponse>(
        `/api/applications/${props.applicationId}/coordination-meeting`,
      ).catch(() => ({ meetings: [] })),
      $fetch<ViolationSummaryRecord[]>(
        `/api/applications/${props.applicationId}/violations`,
      ).catch(() => []),
    ])
    const venues = venueCapabilities.venues ?? []
    const hasLargeAmericanQuickConnector = (venue: ElectricityVenueCapability) =>
      venue.hasLargeAmericanQuickConnector
      ?? venue.supplies?.some(supply => supply.connector?.trim() === '大美規快速接頭')
      ?? false
    const requiresElectricianAndPowerEstimates = venues.some(hasLargeAmericanQuickConnector)
    const requiresSelfSuppliedEquipmentSelection = venues.some(venue =>
      venue.hasWallOutlet
      || venue.supplies?.some(supply =>
        supply.type === 'outlet' || supply.connector?.trim() === '壁插',
      ),
    )
    const supportsSelfSuppliedEquipment = requiresElectricianAndPowerEstimates
      || requiresSelfSuppliedEquipmentSelection

    return {
      sections: Object.fromEntries(sectionEntries) as Record<string, Record<string, unknown>>,
      electricityCapabilities: {
        requiresElectricianAndPowerEstimates,
        requiresSelfSuppliedEquipmentSelection,
        supportsSelfSuppliedEquipment,
      },
      hasPendingCoordinationUpload:
        coordinationMeeting.meetings?.some(meeting => meeting.status === 'awaiting_signature') ?? false,
      violationCount: violations.length,
    }
  },
  {
    default: () => ({
      sections: {} as Record<string, Record<string, unknown>>,
      electricityCapabilities: {
        requiresElectricianAndPowerEstimates: false,
        requiresSelfSuppliedEquipmentSelection: false,
        supportsSelfSuppliedEquipment: false,
      },
      hasPendingCoordinationUpload: false,
      violationCount: 0,
    }),
  },
)

const liveSectionData = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${props.applicationId}`,
  () => ({}),
)

const sectionData = computed(() => {
  const sections = {
    ...(progressPayload.value?.sections ?? {}),
    ...liveSectionData.value,
  }
  const electricity = sections.electricity ?? {}
  const capabilities = progressPayload.value?.electricityCapabilities

  return {
    ...sections,
    electricity: {
      ...electricity,
      requiresElectricianAndPowerEstimates:
        electricity.requiresElectricianAndPowerEstimates
        ?? capabilities?.requiresElectricianAndPowerEstimates
        ?? false,
      requiresSelfSuppliedEquipmentSelection:
        electricity.requiresSelfSuppliedEquipmentSelection
        ?? capabilities?.requiresSelfSuppliedEquipmentSelection
        ?? false,
      supportsSelfSuppliedEquipment:
        electricity.supportsSelfSuppliedEquipment
        ?? capabilities?.supportsSelfSuppliedEquipment
        ?? false,
    },
  }
})

const applicationData = computed(() => ({
  basicInfo: sectionData.value['basic-info'] ?? {},
}))

const visibleSteps = computed(() => {
  return FORM_STEPS.filter((step) => {
    if (!step.conditionFn) return true
    return step.conditionFn(applicationData.value)
  })
})

const freelyAccessibleStepKeys = new Set(['coordination', 'violation'])

const currentStepKey = computed(() => {
  const path = route.path
  const segments = path.split('/')
  return segments[segments.length - 1] || 'basic-info'
})
const currentStepLocked = computed(() => editState.isSectionLocked(currentStepKey.value))
const hasPendingCoordinationUpload = computed(() =>
  progressPayload.value?.hasPendingCoordinationUpload ?? false,
)
const violationCount = computed(() => progressPayload.value?.violationCount ?? 0)

function isMissingValue(value: unknown) {
  return value === undefined
    || value === null
    || value === ''
    || (Array.isArray(value) && value.length === 0)
}

function calculateCompletionPercent(
  key: string,
  schema: ZodObject<ZodRawShape>,
  data: Record<string, unknown> | undefined,
  basicInfo: Record<string, unknown>,
  venueIds: string[],
  hasOutdoor: boolean,
) {
  if (key === 'fire-protection') {
    return calculateFireProtectionCompletionPercent(
      data,
      isFireProtectionPlanExempt(basicInfo),
    )
  }
  if (!data || Object.keys(data).length === 0) return 0
  if (key === 'activity-flow') return calculateActivityFlowCompletionPercent(data)
  if (key === 'basic-info') return calculateBasicInfoCompletionPercent(data)
  if (key === 'electricity') return calculateElectricityCompletionPercent(data)
  if (key === 'fire-isolation') return calculateFireIsolationCompletionPercent(data)
  if (key === 'inspection') {
    return calculateInspectionCompletionPercent()
  }
  if (key === 'insurance') return calculateInsuranceCompletionPercent(data)
  if (key === 'outdoor') return calculateOutdoorCompletionPercent(data)
  if (key === 'personnel') return calculatePersonnelCompletionPercent(data)
  if (key === 'vehicle') return calculateVehicleCompletionPercent(data)
  if (key === 'venue-layout') return calculateVenueLayoutCompletionPercent(data, venueIds)

  const shape = ((schema as any).shape ?? (schema as any)._def?.schema?.shape ?? {}) as Record<string, ZodTypeAny>
  const requiredEntries = Object.entries(shape).filter(([, fieldSchema]) => {
    return !fieldSchema.isOptional() && !fieldSchema.isNullable()
  })

  if (requiredEntries.length === 0) return 100

  const completed = requiredEntries.reduce((count, [key, fieldSchema]) => {
    const value = data[key]
    if (isMissingValue(value)) return count

    return fieldSchema.safeParse(value).success ? count + 1 : count
  }, 0)

  return Math.round((completed / requiredEntries.length) * 100)
}

const stepProgress = computed<Record<string, number>>(() => {
  const basicInfo = sectionData.value['basic-info']
  const venueIds = Array.isArray(basicInfo?.venueIds)
    ? basicInfo.venueIds.filter((venueId): venueId is string => typeof venueId === 'string')
    : []
  const hasOutdoor = sectionData.value.outdoor?.hasOutdoorInstallations === 'yes'

  return Object.fromEntries(
    Object.entries(progressSchemas).map(([key, schema]) => [
      key,
      calculateCompletionPercent(
        key,
        schema,
        sectionData.value[key],
        basicInfo ?? {},
        venueIds,
        hasOutdoor,
      ),
    ]),
  )
})

function getStepProgress(key: string) {
  if (!progressStepKeys.has(key)) return null
  return stepProgress.value[key] ?? 0
}

function shouldShowProgress(key: string) {
  return progressStepKeys.has(key)
}

function getStepStatus(key: string): 'current' | 'complete' | 'incomplete' {
  if (key === currentStepKey.value) return 'current'
  if (key === 'rules' && isRulesAcknowledgementComplete.value) return 'complete'
  if ((getStepProgress(key) ?? 0) >= 100) return 'complete'
  return 'incomplete'
}

function getProgressBadgeClass(key: string) {
  const progress = getStepProgress(key) ?? 0

  if (key === currentStepKey.value) return 'bg-teal-100 text-teal-700'
  if (progress >= 100) return 'bg-green-100 text-green-700'
  if (progress > 0) return 'bg-amber-100 text-amber-700'
  return 'bg-gray-100 text-gray-500'
}

function getStepNumber(index: number) {
  return visibleSteps.value
    .slice(0, index + 1)
    .filter(step => !freelyAccessibleStepKeys.has(step.key))
    .length
}

function shouldBlockRulesNavigation(index: number, stepKey: string) {
  if (currentStepLocked.value) return false
  if (freelyAccessibleStepKeys.has(stepKey)) return false

  return currentStepKey.value === 'rules'
    && index >= 1
    && hasIncompleteRules.value
}

async function saveAcknowledgementBeforeLeaving(
  section: 'rules',
  data: object,
) {
  await $fetch(`/api/applications/${props.applicationId}/auto-save`, {
    method: 'POST',
    body: {
      section,
      data,
    },
  })
}

async function handleStepClick(event: MouseEvent, index: number, stepKey: string, navigate: (event?: MouseEvent) => void) {
  if (shouldBlockRulesNavigation(index, stepKey)) {
    event.preventDefault()
    notificationStore.add('warning', ruleAcknowledgementTitle, ruleAcknowledgementMessage, 7000)
    return
  }

  if (!currentStepLocked.value && currentStepKey.value === 'rules' && index >= 1 && !freelyAccessibleStepKeys.has(stepKey) && isRulesAcknowledgementComplete.value) {
    event.preventDefault()

    try {
      await saveAcknowledgementBeforeLeaving('rules', rulesAcknowledgementData.value)
    } catch {
      notificationStore.add('error', '儲存失敗', '場地使用注意事項暫存失敗，請稍後再試', 7000)
      return
    }
  }

  navigate()
}
</script>

<template>
  <div class="space-y-1">
    <template
      v-for="(step, index) in visibleSteps"
      :key="step.key"
    >
      <h3
        v-if="index === 0 || step.key === 'basic-info'"
        class="mb-3 px-2 text-xs font-semibold uppercase tracking-wider text-gray-400"
        :class="{
          'mt-4': step.key === 'basic-info',
        }"
      >
        {{ index === 0 ? '必要須知' : '申請步驟' }}
      </h3>

      <NuxtLink
        :to="`/apply/${applicationId}/${step.key}`"
        custom
        v-slot="{ href, navigate }"
      >
        <a
          :href="href"
          class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors"
          :class="{
            'bg-teal-50 font-medium text-teal-700': getStepStatus(step.key) === 'current',
            'text-gray-700 hover:bg-gray-50': getStepStatus(step.key) !== 'current',
          }"
          @click="handleStepClick($event, index, step.key, navigate)"
        >
        <!-- Step indicator -->
        <span
          class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium"
          :class="{
            'bg-teal-700 text-white': getStepStatus(step.key) === 'current',
            'bg-green-100 text-green-700': getStepStatus(step.key) === 'complete',
            'bg-amber-100 text-amber-700': getStepStatus(step.key) === 'incomplete' && step.required,
            'bg-gray-100 text-gray-500': getStepStatus(step.key) === 'incomplete' && !step.required,
          }"
        >
          <LucideCheck v-if="getStepStatus(step.key) === 'complete'" class="h-3.5 w-3.5" />
          <LucideClock v-else-if="step.key === 'coordination'" class="h-3.5 w-3.5" />
          <LucideFileWarning v-else-if="step.key === 'violation'" class="h-3.5 w-3.5" />
          <span v-else>{{ getStepNumber(index) }}</span>
        </span>

        <span class="min-w-0 flex-1 truncate">{{ step.label }}</span>

        <LucideCircleAlert
          v-if="step.key === 'coordination' && hasPendingCoordinationUpload"
          class="h-4 w-4 shrink-0 text-red-600"
          aria-label="有技術會議紀錄待上傳"
        />

        <span
          v-if="step.key === 'violation' && violationCount > 0"
          class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-red-600 bg-transparent text-[10px] font-bold leading-none text-red-600"
          :aria-label="`共有 ${violationCount} 筆違規事項`"
        >
          {{ violationCount }}
        </span>

        <LucideLock
          v-if="editState.isSectionLocked(step.key)"
          class="h-3.5 w-3.5 shrink-0 text-gray-400"
          aria-label="此項目目前已鎖定"
        />

        <span
          v-else-if="step.key === 'inspection'"
          class="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500"
        >
          非必填
        </span>

        <span
          v-else-if="shouldShowProgress(step.key)"
          class="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
          :class="getProgressBadgeClass(step.key)"
        >
          {{ getStepProgress(step.key) }}%
        </span>

        <!-- Required badge -->
        <span
          v-else-if="step.required && getStepStatus(step.key) === 'incomplete'"
          class="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700"
        >
          必填
        </span>
        </a>
      </NuxtLink>
    </template>

    <div class="mt-4 border-t border-gray-100 pt-4">
      <NuxtLink
        :to="`/apply/${applicationId}/history`"
        class="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
        :class="currentStepKey === 'history'
          ? 'bg-teal-50 text-teal-700'
          : 'text-gray-700 hover:bg-gray-50'"
      >
        <LucideHistory class="h-4 w-4" />
        歷史歷程
      </NuxtLink>
    </div>

    <!-- Preview link -->
    <div class="mt-1">
      <NuxtLink
        :to="`/apply/${applicationId}/preview`"
        custom
        v-slot="{ href, navigate }"
      >
        <a
          :href="href"
          class="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          @click="handleStepClick($event, Number.POSITIVE_INFINITY, 'preview', navigate)"
        >
          <LucideEye class="h-4 w-4" />
          送出申請
        </a>
      </NuxtLink>
    </div>
  </div>
</template>
