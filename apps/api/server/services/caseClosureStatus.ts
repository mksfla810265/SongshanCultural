import { addMonths, closedAt, type schema } from '@vms/core'
import { hasAnyRole, type SessionUser } from '../utils/authUser'
import type { Application } from './applicationForm'
import type { CaseClosure } from './applications'
import type { Assignment } from './assignments'
import { managesOperations } from './caseAccess'
import { APPROVAL_LEVELS, hasLegacyFormData } from './caseWrites'

/**
 * The steps of closing a case: the handler gathers everything and sends it to
 * the manager, who closes it or sends it back. A closed case can be reopened
 * for three months.
 */

export type ClosureStatus = 'pending' | 'review-handler' | 'review-manager' | 'completed'

/** Statuses of the former, longer procedure, and what they count as now. */
const LEGACY_STATUSES: Record<string, ClosureStatus> = {
  'applicant-filling': 'pending',
  'review-ops': 'review-handler',
  'review-accounting': 'review-manager',
  'review-final': 'review-manager',
}

const STATUSES: readonly ClosureStatus[] = ['pending', 'review-handler', 'review-manager', 'completed']

export const ACCEPTED_STATUSES: readonly string[] = [...STATUSES, ...Object.keys(LEGACY_STATUSES)]

export function currentStatusName(status: string): ClosureStatus {
  return LEGACY_STATUSES[status] ?? (status as ClosureStatus)
}

export type Approval = typeof schema.caseClosureApprovals.$inferSelect

/** A case with what its closure status depends on. */
export interface ClosureCase {
  application: Application
  closure: CaseClosure | null
  approvals: Approval[]
  assignments: Assignment[]
}

export function closureStatus({ application, closure, approvals, assignments }: ClosureCase): ClosureStatus {
  if (application.status === 'closed') return 'completed'
  const initial = assignments.length > 0 ? 'review-handler' : 'pending'
  if (closure?.status) {
    const status = currentStatusName(closure.status)
    return status === 'pending' ? initial : status
  }
  if (!closure || !hasLegacyFormData(closure)) return initial

  const pending = APPROVAL_LEVELS.find((level) => !approvals.some((row) => row.level === level && row.approved))
  if (!pending) return 'completed'
  return pending === 'operations' ? 'review-handler' : 'review-manager'
}

export function reopenUntil(closure: CaseClosure | null): Date | null {
  const closed = closedAt(closure)
  return closed && addMonths(closed, 3)
}

export function canReopen(closure: CaseClosure | null): boolean {
  const deadline = reopenUntil(closure)
  return deadline !== null && new Date() <= deadline
}

/** What the user may change the status to. */
export function allowedTransitions(item: ClosureCase, user: SessionUser): ClosureStatus[] {
  if (item.assignments.length === 0) return []
  const status = closureStatus(item)
  if (managesOperations(user)) {
    if (status === 'review-handler') return ['review-manager', 'completed']
    if (status === 'review-manager') return ['review-handler', 'completed']
    return status === 'completed' && canReopen(item.closure) ? ['review-manager'] : []
  }
  const isHandler = hasAnyRole(user, ['operations_staff']) && item.assignments.some(({ row }) => row.assigneeId === user.id)
  return isHandler && status === 'review-handler' ? ['review-manager'] : []
}
