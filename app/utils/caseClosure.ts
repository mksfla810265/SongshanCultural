import type { BusinessVerifyVenueDates } from '~~/shared/types'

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
