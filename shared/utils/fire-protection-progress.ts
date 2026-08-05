export interface FireProtectionProgressInput {
  evacuationPlanFileId?: string | null
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

export function calculateFireProtectionCompletionPercent(
  data: FireProtectionProgressInput | null | undefined,
) {
  return hasText(data?.evacuationPlanFileId) ? 100 : 0
}
