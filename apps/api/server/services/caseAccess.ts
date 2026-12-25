import { getRouterParam, type H3Event } from 'h3'
import type { SQL } from 'drizzle-orm'
import { getDb } from '@vms/core'
import type { Db, SignatureTx } from '../utils/db'
import { hasAnyRole, type SessionUser } from '../utils/authUser'
import { forbidden } from '../utils/errors'
import type { Input } from '../utils/input'
import { requireSessionUser } from '../utils/session'
import { assignedCondition } from './activityCalendar'
import type { Application } from './applicationForm'
import { isAssignedToOperations, requireApplication } from './applications'
import { changeCase } from './caseWrites'

/** Which cases staff may work on. */

export function managesOperations(user: SessionUser): boolean {
  return hasAnyRole(user, ['operations_manager'])
}

/**
 * Condition on the cases a user gets to see on the operations and venue
 * operations pages: operations staff those assigned to them, venue operations
 * those assigned to anyone in operations. Undefined when not limited.
 */
export function caseScope(user: SessionUser): SQL | undefined {
  if (managesOperations(user)) return undefined
  if (user.roles.includes('operations_staff')) {
    return assignedCondition({ department: 'operations', assigneeId: user.id })
  }
  return user.roles.includes('venue_ops') ? assignedCondition({ department: 'operations' }) : undefined
}

export const OUT_OF_SCOPE = '目前帳號未被授權存取此活動。'

/** Whether the case is within caseScope(). */
export async function isCaseInScope(user: SessionUser, applicationId: number, db: Db): Promise<boolean> {
  if (managesOperations(user)) return true
  const isStaff = user.roles.includes('operations_staff')
  if (!isStaff && !user.roles.includes('venue_ops')) return true
  return isAssignedToOperations(applicationId, isStaff ? user.id : undefined, db)
}

/** 403 when the case is outside caseScope(). */
export async function requireCaseInScope(user: SessionUser, applicationId: number, db: Db) {
  if (!await isCaseInScope(user, applicationId, db)) throw forbidden(OUT_OF_SCOPE)
}

/** The case in the URL (`activityId`), for reading. */
export async function scopedCase(event: H3Event): Promise<Application> {
  const application = await requireApplication(getRouterParam(event, 'activityId'))
  await requireCaseInScope(requireSessionUser(event), application.id, getDb())
  return application
}

/** changeCase() on the case in the URL (`activityId`). */
export function changeScopedCase<T>(
  event: H3Event,
  task: (tx: SignatureTx, application: Application, input: Input) => Promise<T>,
): Promise<T> {
  const user = requireSessionUser(event)
  return changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    await requireCaseInScope(user, application.id, tx)
    return task(tx, application, input)
  })
}

/** Whether the user works on this very case: assigned operations staff, or venue operations once anyone is assigned. */
export async function worksOnCase(user: SessionUser, applicationId: number, db: Db): Promise<boolean> {
  if (user.roles.includes('operations_staff') && await isAssignedToOperations(applicationId, user.id, db)) return true
  return user.roles.includes('venue_ops') && await isAssignedToOperations(applicationId, undefined, db)
}

/** 403 unless the user manages operations or is the operations staff assigned to the case. */
export async function requireOperationsHandler(user: SessionUser, applicationId: number, message: string, db: Db) {
  if (managesOperations(user)) return
  if (user.roles.includes('operations_staff') && await isAssignedToOperations(applicationId, user.id, db)) return
  throw forbidden(message)
}
