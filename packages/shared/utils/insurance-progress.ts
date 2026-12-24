export interface InsuranceProgressInput {
  policyFileId?: string | null
  confirmedAmountAndLocation?: boolean | null
}

export function calculateInsuranceCompletionPercent(
  data: InsuranceProgressInput | null | undefined,
) {
  if (!data || Object.keys(data).length === 0) return 0

  const completedRequired = [
    typeof data.policyFileId === 'string' && data.policyFileId.trim().length > 0,
    data.confirmedAmountAndLocation === true,
  ].filter(Boolean).length

  return Math.round((completedRequired / 2) * 100)
}
