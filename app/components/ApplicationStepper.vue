<script setup lang="ts">
import { FORM_STEPS } from '~~/shared/constants/form-steps'

const props = defineProps<{
  applicationId: string
}>()

const route = useRoute()
const notificationStore = useNotificationStore()
const {
  isRulesAcknowledgementComplete,
  rulesAcknowledgementData,
  hasIncompleteRules,
  ruleAcknowledgementTitle,
  ruleAcknowledgementMessage,
} = useRulesNavigationGuard(props.applicationId)
const {
  isRegulationsAcknowledgementComplete,
  regulationsAcknowledgementData,
  hasIncompleteRegulations,
  regulationsAcknowledgementTitle,
  regulationsAcknowledgementMessage,
} = useRegulationsNavigationGuard(props.applicationId)

// TODO: fetch application data to evaluate conditional steps
const applicationData = ref<any>({})

const visibleSteps = computed(() => {
  return FORM_STEPS.filter((step) => {
    if (!step.conditionFn) return true
    return step.conditionFn(applicationData.value)
  })
})

const freelyAccessibleStepKeys = new Set(['coordination'])

const currentStepKey = computed(() => {
  const path = route.path
  const segments = path.split('/')
  return segments[segments.length - 1] || 'basic-info'
})

// TODO: fetch completion status per step from server
const completionStatus = ref<Record<string, boolean>>({})

function getStepStatus(key: string): 'current' | 'complete' | 'incomplete' {
  if (key === currentStepKey.value) return 'current'
  if (key === 'rules' && isRulesAcknowledgementComplete.value) return 'complete'
  if (key === 'regulations' && isRegulationsAcknowledgementComplete.value) return 'complete'
  if (completionStatus.value[key]) return 'complete'
  return 'incomplete'
}

function getStepNumber(index: number) {
  return visibleSteps.value
    .slice(0, index + 1)
    .filter(step => !freelyAccessibleStepKeys.has(step.key))
    .length
}

function shouldBlockRulesNavigation(index: number, stepKey: string) {
  if (freelyAccessibleStepKeys.has(stepKey)) return false

  return currentStepKey.value === 'rules'
    && index >= 1
    && hasIncompleteRules.value
}

function shouldBlockRegulationsNavigation(index: number, stepKey: string) {
  if (freelyAccessibleStepKeys.has(stepKey)) return false

  return currentStepKey.value === 'regulations'
    && index >= 3
    && hasIncompleteRegulations.value
}

async function saveAcknowledgementBeforeLeaving(
  section: 'rules' | 'regulations',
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

  if (shouldBlockRegulationsNavigation(index, stepKey)) {
    event.preventDefault()
    notificationStore.add('warning', regulationsAcknowledgementTitle, regulationsAcknowledgementMessage, 7000)
    return
  }

  if (currentStepKey.value === 'rules' && index >= 1 && !freelyAccessibleStepKeys.has(stepKey) && isRulesAcknowledgementComplete.value) {
    event.preventDefault()

    try {
      await saveAcknowledgementBeforeLeaving('rules', rulesAcknowledgementData.value)
    } catch {
      notificationStore.add('error', '儲存失敗', '場地使用規範暫存失敗，請稍後再試', 7000)
      return
    }
  }

  if (currentStepKey.value === 'regulations' && index >= 3 && !freelyAccessibleStepKeys.has(stepKey) && isRegulationsAcknowledgementComplete.value) {
    event.preventDefault()

    try {
      await saveAcknowledgementBeforeLeaving('regulations', regulationsAcknowledgementData.value)
    } catch {
      notificationStore.add('error', '儲存失敗', '相關法規暫存失敗，請稍後再試', 7000)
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
          <span v-else>{{ getStepNumber(index) }}</span>
        </span>

        <span class="truncate">{{ step.label }}</span>

        <!-- Required badge -->
        <span
          v-if="step.required && getStepStatus(step.key) === 'incomplete'"
          class="ml-auto shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700"
        >
          必填
        </span>
        </a>
      </NuxtLink>
    </template>

    <!-- Preview link -->
    <div class="mt-4 border-t border-gray-100 pt-4">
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
          預覽申請
        </a>
      </NuxtLink>
    </div>
  </div>
</template>
