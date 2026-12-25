import { eq } from 'drizzle-orm'
import { sameSignature, schema } from '@vms/core'
import type { Db, SignatureTx, Tx } from '../utils/db'
import type { SessionUser } from '../utils/authUser'
import { forbidden, httpError } from '../utils/errors'
import type { Input } from '../utils/input'
import { parseTaipei } from '../utils/taipeiTime'
import { validate } from '../utils/validation'
import { isBlank } from '../utils/values'
import type { Application } from './applicationForm'
import { caseClosureOf, isAssignedToOperations } from './applications'
import { managesOperations } from './caseAccess'
import { incompleteItems } from './caseClosureChecks'
import { approvalsOf, loadClosureCases, recordClosureChange, type ClosureChange } from './caseClosures'
import { ACCEPTED_STATUSES, allowedTransitions, canReopen, closureStatus, currentStatusName } from './caseClosureStatus'
import { APPROVAL_LEVELS, updateApplication } from './caseWrites'

/** Changing the closure of a case. */

const table = schema.caseClosures

/** 403 for operations staff the case is not assigned to. */
export async function requireClosureAccess(user: SessionUser, applicationId: number, db: Db) {
  if (managesOperations(user) || !user.roles.includes('operations_staff')) return
  if (await isAssignedToOperations(applicationId, user.id, db)) return
  throw forbidden('Only assigned operations staff can view this case closure.')
}

async function upsertClosure(tx: Tx, applicationId: number, values: Partial<typeof table.$inferInsert>) {
  const now = new Date()
  await tx.insert(table).values({ ...values, applicationId, createdAt: now, updatedAt: now })
    .onDuplicateKeyUpdate({ set: { ...values, updatedAt: now } })
}

export async function saveClosureForm(tx: SignatureTx, application: Application, input: Input) {
  const payload = await validate(input, {
    actualUsageTime: 'nullable|array',
    additionalACTime: 'nullable|array',
    extraGarbageBags: 'nullable|array',
    violations: 'nullable|array',
    evaluationNotes: 'nullable|string|max:16000',
    applicantSignature: 'nullable|string',
    timestamp: 'nullable|date',
  })
  const existing = await caseClosureOf(application.id, tx)
  const signature: string | null = payload.applicantSignature ?? null
  const now = new Date()
  const values = {
    actualUsageTime: payload.actualUsageTime ?? null,
    additionalAcTime: payload.additionalACTime ?? null,
    extraGarbageBags: payload.extraGarbageBags ?? null,
    violations: payload.violations ?? null,
    evaluationNotes: payload.evaluationNotes ?? null,
    applicantSignature: signature,
    applicantSignedAt: isBlank(signature) ? null : existing && sameSignature(existing.applicantSignature, signature) ? existing.applicantSignedAt : now,
    timestamp: parseTaipei(payload.timestamp) ?? now,
  }
  await tx.signatureFiles.save('closure', application.id, values, existing)
  await upsertClosure(tx, application.id, values)
}

const overriddenBy = (user: SessionUser) => ({ statusOverriddenAt: new Date(), statusOverriddenBy: user.id })

/** Moves the case to another step of the closure. */
export async function changeClosureStatus(
  tx: Tx, application: Application, input: Input, change: Pick<ClosureChange, 'user' | 'ip' | 'userAgent'>,
) {
  const { user } = change
  const payload = await validate(input, {
    status: `required|in:${ACCEPTED_STATUSES.join(',')}`,
    note: 'nullable|string|max:1000',
  })
  await requireClosureAccess(user, application.id, tx)
  const [item] = await loadClosureCases([application], tx)
  const from = closureStatus(item!)
  const to = currentStatusName(payload.status)
  const isClosed = application.status === 'closed'

  if (isClosed && to !== 'completed' && !canReopen(item!.closure)) throw httpError(422, '已超過反結案期限')
  if (!allowedTransitions(item!, user).includes(to)) throw forbidden('您沒有權限執行這項結案狀態操作')
  if (from === 'review-handler' && to === 'review-manager') {
    const items = await incompleteItems(application, tx)
    if (items.length > 0) {
      throw httpError(422, '以下項目尚未完成，請處理後再送呈管理人。', { code: 'CASE_CLOSURE_INCOMPLETE', incompleteItems: items })
    }
  }

  await upsertClosure(tx, application.id, {
    status: to,
    ...overriddenBy(user),
    // Closing starts the retention period anew.
    ...(to === 'completed' || isClosed ? { attachmentsPurgedAt: null } : {}),
  })
  await recordClosureChange(application.id, { ...change, from, to, note: payload.note ?? null }, tx)
  if (to === 'completed') return updateApplication(tx, application, { status: 'closed' })
  return isClosed ? updateApplication(tx, application, { status: 'approved' }) : application
}

/** One of the three approvals of the former procedure; the last one closes the case. */
export async function approveClosure(tx: Tx, application: Application, input: Input, user: SessionUser) {
  const payload = await validate(input, {
    level: `required|in:${APPROVAL_LEVELS.join(',')}`,
    approved: 'required|boolean',
    comment: 'nullable|string|max:16000',
  })
  const closure = await caseClosureOf(application.id, tx)
  if (!closure) throw httpError(404, '尚未建立結案資料')
  if (application.status === 'closed') return application

  const now = new Date()
  const values = {
    approved: Boolean(Number(payload.approved)),
    approver: user.name,
    comment: (payload.comment ?? null) as string | null,
    timestamp: now,
    updatedAt: now,
  }
  await tx.insert(schema.caseClosureApprovals)
    .values({ ...values, caseClosureId: closure.id, level: payload.level, createdAt: now })
    .onDuplicateKeyUpdate({ set: values })
  const approvals = (await approvalsOf([closure.id], tx)).get(closure.id)!
  if (!APPROVAL_LEVELS.every((level) => approvals.some((row) => row.level === level && row.approved))) return application

  await tx.update(table).set({ status: 'completed', ...overriddenBy(user), attachmentsPurgedAt: null, updatedAt: now })
    .where(eq(table.id, closure.id))
  return updateApplication(tx, application, { status: 'closed' })
}
