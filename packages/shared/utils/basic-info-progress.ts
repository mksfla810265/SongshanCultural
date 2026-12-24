export interface BasicInfoProgressInput {
  activityType?: string | null
  admissionType?: string | null
  activityDescription?: string | null
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

export function calculateBasicInfoCompletionPercent(
  data: BasicInfoProgressInput | null | undefined,
) {
  if (!data) return 0

  const completedRequired = [
    data.activityType,
    data.admissionType,
    data.activityDescription,
  ].filter(hasText).length

  return Math.round((completedRequired / 3) * 100)
}
