export type ActivityCaseProgressStage =
  | 'password_not_set'
  | 'password_provided'
  | 'applicant_completed'

export interface ActivityCaseProgress {
  stage?: ActivityCaseProgressStage | string
  label?: string
  description?: string
  passwordConfigured?: boolean
  requiresPasswordChange?: boolean
  applicantSubmitted?: boolean
  revisionCount?: number
}

const fallbackLabels: Record<ActivityCaseProgressStage, string> = {
  password_not_set: '未設定密碼',
  password_provided: '填表中',
  applicant_completed: '已填妥完畢',
}

const stageClasses: Record<ActivityCaseProgressStage, string> = {
  password_not_set: 'bg-amber-50 text-amber-700 ring-amber-100',
  password_provided: 'bg-sky-50 text-sky-700 ring-sky-100',
  applicant_completed: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
}

function knownStage(stage?: string): ActivityCaseProgressStage | null {
  return stage && stage in fallbackLabels ? stage as ActivityCaseProgressStage : null
}

export function activityCaseProgressLabel(progress?: ActivityCaseProgress | null) {
  if (progress?.label) return progress.label

  const stage = knownStage(progress?.stage)
  return stage ? fallbackLabels[stage] : '案件狀態未定'
}

export function activityCaseProgressClass(progress?: ActivityCaseProgress | null) {
  const stage = knownStage(progress?.stage)
  return stage ? stageClasses[stage] : 'bg-gray-50 text-gray-600 ring-gray-100'
}
