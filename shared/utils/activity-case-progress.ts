export type ActivityCaseProgressStage =
  | 'password_not_set'
  | 'password_provided'
  | 'applicant_completed'
  | 'revision_in_progress'
  | 'under_review'
  | 'approved'

export interface ActivityCaseProgress {
  stage?: ActivityCaseProgressStage | string
  label?: string
  description?: string
  passwordConfigured?: boolean
  applicantSubmitted?: boolean
  revisionCount?: number
}

const fallbackLabels: Record<ActivityCaseProgressStage, string> = {
  password_not_set: '尚未開放',
  password_provided: '填寫中',
  applicant_completed: '審核中',
  revision_in_progress: '重填中',
  under_review: '審核中',
  approved: '已核准',
}

const stageClasses: Record<ActivityCaseProgressStage, string> = {
  password_not_set: 'bg-amber-50 text-amber-700 ring-amber-100',
  password_provided: 'bg-sky-50 text-sky-700 ring-sky-100',
  applicant_completed: 'bg-amber-50 text-amber-700 ring-amber-100',
  revision_in_progress: 'bg-orange-50 text-orange-700 ring-orange-100',
  under_review: 'bg-amber-50 text-amber-700 ring-amber-100',
  approved: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
}

function knownStage(stage?: string): ActivityCaseProgressStage | null {
  return stage && stage in fallbackLabels ? stage as ActivityCaseProgressStage : null
}

export function activityCaseProgressLabel(progress?: ActivityCaseProgress | null) {
  if (progress?.label) return progress.label

  const stage = knownStage(progress?.stage)
  return stage ? fallbackLabels[stage] : '尚未設定狀態'
}

export function activityCaseProgressClass(progress?: ActivityCaseProgress | null) {
  const stage = knownStage(progress?.stage)
  return stage ? stageClasses[stage] : 'bg-gray-50 text-gray-600 ring-gray-100'
}
