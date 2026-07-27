export const RULES_ACKNOWLEDGEMENT_TITLE = '無法前往下一步'
export const RULES_ACKNOWLEDGEMENT_MESSAGE = '請先勾選全部場地使用注意事項，再按下一步'

export interface RulesAcknowledgementData {
  constructionAcknowledged: boolean
  vehicleAcknowledged: boolean
  electricityAcknowledged: boolean
  wasteAndCleaningAcknowledged: boolean
  fireSafetyAcknowledged: boolean
  paidAdvertisingAcknowledged: boolean
  outdoorAndSpecialInstallationsAcknowledged: boolean
  otherRemindersAcknowledged: boolean
}

const defaultRulesAcknowledgementData: RulesAcknowledgementData = {
  constructionAcknowledged: false,
  vehicleAcknowledged: false,
  electricityAcknowledged: false,
  wasteAndCleaningAcknowledged: false,
  fireSafetyAcknowledged: false,
  paidAdvertisingAcknowledged: false,
  outdoorAndSpecialInstallationsAcknowledged: false,
  otherRemindersAcknowledged: false,
}

export function useRulesNavigationGuard(applicationId: string) {
  const completionByApplication = useState<Record<string, boolean>>(
    'rules-completion-by-application',
    () => ({}),
  )
  const rulesDataByApplication = useState<Record<string, RulesAcknowledgementData>>(
    'rules-data-by-application',
    () => ({}),
  )

  const isRulesAcknowledgementComplete = computed(() =>
    completionByApplication.value[applicationId] === true,
  )
  const rulesAcknowledgementData = computed<RulesAcknowledgementData>(() =>
    rulesDataByApplication.value[applicationId] ?? defaultRulesAcknowledgementData,
  )
  const hasIncompleteRules = computed(() =>
    Object.values(rulesAcknowledgementData.value).some(value => value !== true),
  )

  function setRulesAcknowledgementComplete(isComplete: boolean) {
    completionByApplication.value = {
      ...completionByApplication.value,
      [applicationId]: isComplete,
    }
  }

  function setRulesAcknowledgementData(data: RulesAcknowledgementData) {
    rulesDataByApplication.value = {
      ...rulesDataByApplication.value,
      [applicationId]: data,
    }
  }

  return {
    isRulesAcknowledgementComplete,
    rulesAcknowledgementData,
    hasIncompleteRules,
    setRulesAcknowledgementComplete,
    setRulesAcknowledgementData,
    ruleAcknowledgementTitle: RULES_ACKNOWLEDGEMENT_TITLE,
    ruleAcknowledgementMessage: RULES_ACKNOWLEDGEMENT_MESSAGE,
  }
}
