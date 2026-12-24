export interface FireProtectionProgressInput {
  evacuationPlanFileId?: string | null
}

interface FireProtectionBasicInfoInput {
  activityStartDate?: string | null
  activityEndDate?: string | null
  venueApplicationDates?: Array<{
    activity?: {
      start?: string | null
      end?: string | null
    } | null
  } | null> | null
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function getInclusiveDayCount(start: unknown, end: unknown) {
  if (!hasText(start) || !hasText(end)) return 0

  const startDate = new Date(`${start.trim().slice(0, 10)}T00:00:00`)
  const endDate = new Date(`${end.trim().slice(0, 10)}T00:00:00`)
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return 0

  return Math.floor((endDate.getTime() - startDate.getTime()) / 86400000) + 1
}

export function isFireProtectionPlanExempt(
  value: unknown,
) {
  const basicInfo = value as FireProtectionBasicInfoInput | null | undefined
  const venuePeriods = Array.isArray(basicInfo?.venueApplicationDates)
    ? basicInfo.venueApplicationDates
    : []

  if (venuePeriods.length > 0) {
    return venuePeriods.every((period) => {
      const dayCount = getInclusiveDayCount(period?.activity?.start, period?.activity?.end)
      return dayCount > 0 && dayCount < 7
    })
  }

  const dayCount = getInclusiveDayCount(
    basicInfo?.activityStartDate,
    basicInfo?.activityEndDate,
  )

  return dayCount > 0 && dayCount < 7
}

export function calculateFireProtectionCompletionPercent(
  data: FireProtectionProgressInput | null | undefined,
  planExempt = false,
) {
  return planExempt || hasText(data?.evacuationPlanFileId) ? 100 : 0
}
