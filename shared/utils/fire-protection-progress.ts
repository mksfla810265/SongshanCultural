export const fireProtectionTeamRoleKeys = [
  'commander',
  'viceCommander',
  'reporterLeader',
  'firefighterLeader',
  'guideLeader',
] as const

type FireProtectionTeamRoleKey = typeof fireProtectionTeamRoleKeys[number]

interface FireProtectionTeamMember {
  name?: string | null
  phone?: string | null
}

export interface FireProtectionProgressInput {
  evacuationPlanFileId?: string | null
  personnelDeploymentFileId?: string | null
  commander?: FireProtectionTeamMember | null
  viceCommander?: FireProtectionTeamMember | null
  reporterLeader?: FireProtectionTeamMember | null
  firefighterLeader?: FireProtectionTeamMember | null
  guideLeader?: FireProtectionTeamMember | null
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

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

function getInclusiveDayCount(start: unknown, end: unknown) {
  if (!hasText(start) || !hasText(end)) return 0

  const startDate = new Date(`${start}T00:00:00`)
  const endDate = new Date(`${end}T00:00:00`)
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return 0

  return Math.floor((endDate.getTime() - startDate.getTime()) / 86400000) + 1
}

export function requiresFireProtectionTeam(
  basicInfo: FireProtectionBasicInfoInput | null | undefined,
) {
  const venuePeriods = Array.isArray(basicInfo?.venueApplicationDates)
    ? basicInfo.venueApplicationDates
      .map(item => getInclusiveDayCount(item?.activity?.start, item?.activity?.end))
      .filter(dayCount => dayCount > 0)
    : []

  if (venuePeriods.length > 0) {
    return venuePeriods.some(dayCount => dayCount > 7)
  }

  return getInclusiveDayCount(
    basicInfo?.activityStartDate,
    basicInfo?.activityEndDate,
  ) > 7
}

export function calculateFireProtectionCompletionPercent(
  data: FireProtectionProgressInput | null | undefined,
  requiresFireTeam: boolean,
) {
  const requiredItemStates = [
    hasText(data?.evacuationPlanFileId),
  ]

  if (requiresFireTeam) {
    requiredItemStates.push(hasText(data?.personnelDeploymentFileId))

    fireProtectionTeamRoleKeys.forEach((key: FireProtectionTeamRoleKey) => {
      requiredItemStates.push(
        hasText(data?.[key]?.name),
        hasText(data?.[key]?.phone),
      )
    })
  }

  const completedRequired = requiredItemStates.filter(Boolean).length

  return Math.round((completedRequired / requiredItemStates.length) * 100)
}
