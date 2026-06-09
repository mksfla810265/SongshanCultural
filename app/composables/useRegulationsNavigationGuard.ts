export const REGULATIONS_ACKNOWLEDGEMENT_TITLE = '無法前往下一步'
export const REGULATIONS_ACKNOWLEDGEMENT_MESSAGE = '請先勾選全部相關法規事項，再按下一步'

export interface RegulationsAcknowledgementData {
  venueDrawingsAcknowledged: boolean
  venueItemsAcknowledged: boolean
  venueSafetyAcknowledged: boolean
  outdoorRegulationsAcknowledged: boolean
  venueManagementAcknowledged: boolean
  adSlotsAcknowledged: boolean
}

const defaultRegulationsAcknowledgementData: RegulationsAcknowledgementData = {
  venueDrawingsAcknowledged: false,
  venueItemsAcknowledged: false,
  venueSafetyAcknowledged: false,
  outdoorRegulationsAcknowledged: false,
  venueManagementAcknowledged: false,
  adSlotsAcknowledged: false,
}

export function useRegulationsNavigationGuard(applicationId: string) {
  const completionByApplication = useState<Record<string, boolean>>(
    'regulations-completion-by-application',
    () => ({}),
  )
  const regulationsDataByApplication = useState<Record<string, RegulationsAcknowledgementData>>(
    'regulations-data-by-application',
    () => ({}),
  )

  const isRegulationsAcknowledgementComplete = computed(() =>
    completionByApplication.value[applicationId] === true,
  )
  const regulationsAcknowledgementData = computed<RegulationsAcknowledgementData>(() =>
    regulationsDataByApplication.value[applicationId] ?? defaultRegulationsAcknowledgementData,
  )
  const hasIncompleteRegulations = computed(() =>
    Object.values(regulationsAcknowledgementData.value).some(value => value !== true),
  )

  function setRegulationsAcknowledgementComplete(isComplete: boolean) {
    completionByApplication.value = {
      ...completionByApplication.value,
      [applicationId]: isComplete,
    }
  }

  function setRegulationsAcknowledgementData(data: RegulationsAcknowledgementData) {
    regulationsDataByApplication.value = {
      ...regulationsDataByApplication.value,
      [applicationId]: data,
    }
  }

  return {
    isRegulationsAcknowledgementComplete,
    regulationsAcknowledgementData,
    hasIncompleteRegulations,
    setRegulationsAcknowledgementComplete,
    setRegulationsAcknowledgementData,
    regulationsAcknowledgementTitle: REGULATIONS_ACKNOWLEDGEMENT_TITLE,
    regulationsAcknowledgementMessage: REGULATIONS_ACKNOWLEDGEMENT_MESSAGE,
  }
}
