import type { H3Event } from 'h3'
import { eq } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { withSignatures, type Db, type SignatureTx, type Tx } from '../utils/db'
import { requireSessionUser } from '../utils/session'
import { httpError, notFound } from '../utils/errors'
import { bodyInput, type Input } from '../utils/input'
import { isBlank } from '../utils/values'
import type { Application } from './applicationForm'
import { caseClosureOf, findApplication, type CaseClosure } from './applications'
import { caseFileIds, withAttachments } from './attachments'

/**
 * Changes to the content of a case. Once its closure is under review (or the
 * case is closed) the content is frozen until it is sent back.
 */

const LOCKED_STATUSES = new Set(['review-manager', 'review-accounting', 'review-final', 'completed'])

export const APPROVAL_LEVELS = ['operations', 'accounting', 'executive'] as const

/** Closures filled in before the review status existed hold form data but no status. */
export function hasLegacyFormData(closure: CaseClosure): boolean {
  return [
    closure.actualUsageTime, closure.additionalAcTime, closure.extraGarbageBags,
    closure.violations, closure.evaluationNotes, closure.applicantSignature,
  ].some((value) => !isBlank(value))
}

async function isClosureLocked(closure: CaseClosure | null, db: Db): Promise<boolean> {
  if (!closure) return false
  if (closure.status) return LOCKED_STATUSES.has(closure.status)
  if (!hasLegacyFormData(closure)) return false

  const approvals = await db.select().from(schema.caseClosureApprovals)
    .where(eq(schema.caseClosureApprovals.caseClosureId, closure.id))
  const pending = APPROVAL_LEVELS.find((level) => !approvals.some((row) => row.level === level && row.approved))
  return pending !== 'operations'
}

/** 423 when the case can no longer be changed. */
export async function requireCaseUnlocked(application: Application, db: Db) {
  if (application.status !== 'closed' && !await isClosureLocked(await caseClosureOf(application.id, db), db)) return
  throw httpError(423, '案件已送交管理人員審核，內容已鎖定；退回承辦人員後才可再次調整。', { code: 'CASE_CLOSURE_LOCKED' })
}

/**
 * Runs a change to a case in one transaction that holds the application row,
 * so it cannot overlap with another change or with the closure moving on.
 * Handles the checks every such write needs: the case exists, it is not
 * locked (unless `evenIfLocked`, for the closure's own steps), and the files
 * the body refers to are still there.
 */
export async function changeCase<T>(
  event: H3Event,
  applicationId: unknown,
  task: (tx: SignatureTx, application: Application, input: Input) => Promise<T>,
  { evenIfLocked = false } = {},
): Promise<T> {
  const input = await bodyInput(event)
  const existingFileIds = async () => {
    const application = await findApplication(applicationId)
    return application ? caseFileIds(application.id, getDb()) : []
  }
  return withAttachments(input, existingFileIds, () => withSignatures(requireSessionUser(event).id, async (tx) => {
    const application = await findApplication(applicationId, tx, { lock: true })
    if (!application) throw notFound()
    if (!evenIfLocked) await requireCaseUnlocked(application, tx)
    return task(tx, application, input)
  }))
}

/** Updates the application row and returns it as it is now. */
export async function updateApplication(tx: Tx, application: Application, changes: Partial<Application>): Promise<Application> {
  const values = { ...changes, updatedAt: new Date() }
  await tx.update(schema.applications).set(values).where(eq(schema.applications.id, application.id))
  return { ...application, ...values }
}
