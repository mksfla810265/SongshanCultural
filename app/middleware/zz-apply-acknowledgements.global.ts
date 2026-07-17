import { FORM_STEPS } from '~~/shared/constants/form-steps'

const RULE_KEYS = [
  'electricityAcknowledged',
  'vehicleAcknowledged',
  'wasteAcknowledged',
  'networkAcknowledged',
  'fireIsolationAcknowledged',
  'equipmentAcknowledged',
  'advertisingAcknowledged',
  'otherRemindersAcknowledged',
] as const

const REGULATION_KEYS = [
  'venueDrawingsAcknowledged',
  'venueItemsAcknowledged',
  'venueSafetyAcknowledged',
  'outdoorRegulationsAcknowledged',
  'venueManagementAcknowledged',
  'adSlotsAcknowledged',
] as const

const FREELY_ACCESSIBLE_STEP_KEYS = new Set(['coordination', 'violation', 'downloads'])

function getApplyStep(path: string) {
  const match = path.match(/^\/apply\/([^/]+)\/([^/?#]+)/)
  if (!match) return null

  return {
    applicationId: match[1],
    stepKey: match[2],
  }
}

function getStepIndex(stepKey: string) {
  if (stepKey === 'preview') return Number.POSITIVE_INFINITY
  return FORM_STEPS.findIndex(step => step.key === stepKey)
}

function isAcknowledgementComplete(data: unknown, keys: readonly string[]) {
  if (!data || typeof data !== 'object') return false
  return keys.every(key => (data as Record<string, unknown>)[key] === true)
}

export default defineNuxtRouteMiddleware(async (to) => {
  const authStore = useAuthStore()
  if (authStore.role !== 'applicant') return

  const routeStep = getApplyStep(to.path)
  if (!routeStep) return
  if (FREELY_ACCESSIBLE_STEP_KEYS.has(routeStep.stepKey)) return

  const targetIndex = getStepIndex(routeStep.stepKey)
  if (targetIndex <= 0) return

  const rulesGuard = useRulesNavigationGuard(routeStep.applicationId)
  const rules = await $fetch(`/api/applications/${routeStep.applicationId}/rules`).catch(() => null)
  const rulesComplete = isAcknowledgementComplete(rules, RULE_KEYS)
  rulesGuard.setRulesAcknowledgementData(
    Object.fromEntries(RULE_KEYS.map(key => [key, (rules as Record<string, unknown> | null)?.[key] === true])) as RulesAcknowledgementData,
  )
  rulesGuard.setRulesAcknowledgementComplete(rulesComplete)

  if (!rulesComplete) {
    return navigateTo(`/apply/${routeStep.applicationId}/rules`, { replace: true })
  }

  if (targetIndex <= 1) return

  const regulationsGuard = useRegulationsNavigationGuard(routeStep.applicationId)
  const regulations = await $fetch(`/api/applications/${routeStep.applicationId}/regulations`).catch(() => null)
  const regulationsComplete = isAcknowledgementComplete(regulations, REGULATION_KEYS)
  regulationsGuard.setRegulationsAcknowledgementData(
    Object.fromEntries(REGULATION_KEYS.map(key => [key, (regulations as Record<string, unknown> | null)?.[key] === true])) as RegulationsAcknowledgementData,
  )
  regulationsGuard.setRegulationsAcknowledgementComplete(regulationsComplete)

  if (!regulationsComplete) {
    return navigateTo(`/apply/${routeStep.applicationId}/regulations`, { replace: true })
  }
})
