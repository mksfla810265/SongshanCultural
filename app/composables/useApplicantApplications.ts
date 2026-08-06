export interface ApplicantApplicationSummary {
  id: string
  basicInfo?: {
    organizationName?: string | null
    activityName?: string | null
  } | null
}

export function useApplicantApplications() {
  return useFetch<ApplicantApplicationSummary[]>('/api/applications', {
    key: 'applicant-applications',
  })
}
