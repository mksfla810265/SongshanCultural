import type { BusinessVerifyVenueDates } from '~~/shared/types'

export type ClosureStatus = 'pending' | 'review-handler' | 'review-manager' | 'completed'
export type LegacyClosureStatus = 'applicant-filling' | 'review-ops' | 'review-accounting' | 'review-final'

export interface ClosureTransitionTarget extends Pick<CaseClosureReopenInfo, 'allowedClosureTransitions' | 'reopenUntil' | 'reopenUntilAt'> {
  id: string
  activityName?: string
  closureStatus: ClosureStatus
}

export interface CaseClosureReopenInfo {
  closedAt?: string | null
  canReopen?: boolean
  reopenUntil?: string | null
  reopenUntilAt?: string | null
  reopenState?: 'not-closed' | 'reopenable' | 'expired'
  allowedClosureTransitions?: ClosureStatus[]
}

export const closureStatusLabels: Record<ClosureStatus, string> = {
  pending: '待結案',
  'review-handler': '承辦人員',
  'review-manager': '管理人',
  completed: '結案',
}

export const closureStatusColors: Record<ClosureStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-100',
  'review-handler': 'bg-blue-50 text-blue-700 ring-blue-100',
  'review-manager': 'bg-orange-50 text-orange-700 ring-orange-100',
  completed: 'bg-green-50 text-green-700 ring-green-100',
}

export function normalizeClosureStatus(status?: ClosureStatus | LegacyClosureStatus | null): ClosureStatus | undefined {
  switch (status) {
    case 'applicant-filling':
      return 'pending'
    case 'review-ops':
      return 'review-handler'
    case 'review-accounting':
    case 'review-final':
      return 'review-manager'
    case 'pending':
    case 'review-handler':
    case 'review-manager':
    case 'completed':
      return status
  }
}

interface ContactInfo {
  name?: string
  phone?: string
  email?: string
}

export interface CaseClosureActivityInfo {
  businessContacts?: ContactInfo | Array<ContactInfo | null> | null
  primaryContact?: ContactInfo | null
  venueIds?: string[] | null
  venueName?: string | null
  venueApplicationDates?: BusinessVerifyVenueDates | BusinessVerifyVenueDates[] | null
  moveInStartDate?: string | null
  moveInEndDate?: string | null
  activityStartDate?: string | null
  activityEndDate?: string | null
  moveOutStartDate?: string | null
  moveOutEndDate?: string | null
}

interface ClosureStaff {
  id: string
  name?: string | null
}

interface ClosureAssignment {
  assignee?: ClosureStaff | null
  assigner?: ClosureStaff | null
}

export interface CaseClosurePersonnel {
  businessHandlerName?: string | null
  assignment?: ClosureAssignment | null
  assignments?: ClosureAssignment[] | null
}

export function caseClosureHasOperationsAssignment(activity: CaseClosurePersonnel) {
  return Boolean(activity.assignments?.length || activity.assignment)
}

export function caseClosureCanReopen(activity: CaseClosureReopenInfo, now = Date.now()) {
  const deadline = Date.parse(activity.reopenUntilAt ?? '')
  return activity.reopenState !== 'expired'
    && !(deadline < now)
    && activity.allowedClosureTransitions?.includes('review-manager') === true
}

export function caseClosureReopenMessage(
  activity: CaseClosureReopenInfo & CaseClosurePersonnel,
  closureStatus: ClosureStatus,
) {
  if (closureStatus !== 'completed' || caseClosureCanReopen(activity)) return null
  if (activity.reopenState === 'expired' && (activity.reopenUntilAt || activity.reopenUntil)) return '已過可解除案件時間'
  if (activity.canReopen) {
    if (!caseClosureHasOperationsAssignment(activity)) return '尚未指派維運承辦，無法解除結案'
    return '目前帳號無權限解除結案'
  }
  return '無法解除結案'
}

function contactText(contact?: ContactInfo | null) {
  return [contact?.name, contact?.phone, contact?.email]
    .map(value => String(value ?? '').trim())
    .filter(Boolean)
    .join(' / ')
}

export function caseClosureContactLines(activity: CaseClosureActivityInfo) {
  const contacts = activity.businessContacts
  const rows = Array.isArray(contacts) ? contacts : [contacts]
  const lines = rows.map(contactText).filter(Boolean)

  return lines.length ? [...new Set(lines)] : [contactText(activity.primaryContact) || '-']
}

export function caseClosurePersonnel(activity: CaseClosurePersonnel) {
  const assignments = activity.assignments?.length ? activity.assignments : [activity.assignment]
  const assignees = assignments.map(assignment => assignment?.assignee?.name?.trim()).filter(Boolean)
  const assigners = assignments.map(assignment => assignment?.assigner?.name?.trim()).filter(Boolean)

  return [
    { label: '業務承辦', value: activity.businessHandlerName?.trim() || '未記錄', color: 'bg-violet-50 text-violet-700' },
    { label: '維運承辦', value: [...new Set(assignees)].join('、') || '尚未指派', color: 'bg-teal-50 text-teal-700' },
    { label: '維運管理', value: [...new Set(assigners)].join('、') || '-', color: 'bg-yellow-100 text-yellow-900' },
  ]
}
