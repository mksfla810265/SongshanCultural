export interface ActivityFlowProgressInput {
  flowFileId?: string | null
  hasLargeItems?: 'yes' | 'no' | '' | null
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

export function calculateActivityFlowCompletionPercent(
  data: ActivityFlowProgressInput | null | undefined,
) {
  if (!data) return 0

  const completedRequired = [
    hasText(data.flowFileId),
    data.hasLargeItems === 'yes' || data.hasLargeItems === 'no',
  ].filter(Boolean).length

  return Math.round((completedRequired / 2) * 100)
}
