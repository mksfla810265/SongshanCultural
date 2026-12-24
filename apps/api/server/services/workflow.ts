import { and, asc, eq, inArray } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import type { Db } from '../utils/db'
import { isoOrNull } from '../utils/taipeiTime'
import { groupBy, list } from '../utils/values'
import { editableBlocks, isFormEditable, type Application } from './applicationForm'
import { usersById } from './applications'

/**
 * The review history of an application. Each step is an audit_logs entry under
 * "application:{id}:workflow"; the status shown to users follows from them.
 */

type AuditLog = typeof schema.auditLogs.$inferSelect

const ACTIONS = {
  opened: 'application_initial_opened',
  submitted: 'application_submitted',
  reopened: 'application_revision_reopened',
  approved: 'application_approved',
  revoked: 'application_approval_revoked',
} as const

type Action = (typeof ACTIONS)[keyof typeof ACTIONS]

/** An application's workflow entries, oldest first. */
export type WorkflowLogs = readonly AuditLog[]

const resourceOf = (applicationId: number) => `application:${applicationId}:workflow`

export async function workflowLogsOf(ids: readonly number[], db: Db = getDb()): Promise<Map<number, WorkflowLogs>> {
  if (ids.length === 0) return new Map()
  const rows = await db.select().from(schema.auditLogs)
    .where(and(
      inArray(schema.auditLogs.resource, ids.map(resourceOf)),
      inArray(schema.auditLogs.action, Object.values(ACTIONS)),
    ))
    .orderBy(asc(schema.auditLogs.eventTime), asc(schema.auditLogs.id))
  const grouped = groupBy(rows, (row) => row.resource)
  return new Map(ids.map((id) => [id, grouped.get(resourceOf(id)) ?? []]))
}

async function logsOf(application: Application, db: Db): Promise<WorkflowLogs> {
  return (await workflowLogsOf([application.id], db)).get(application.id)!
}

const revisionOf = (log: AuditLog) => Number((log.metadata as any)?.revisionNumber ?? 0) || 0

/** How many times the form has been sent back to the applicant. */
export function revisionCount(application: Application, logs: WorkflowLogs): number {
  const count = logs.filter((log) => log.action === ACTIONS.reopened).length
  // Reopened before the history was recorded.
  return count === 0 && application.formReopenedAt ? 1 : count
}

/** The status as users see it. */
export function effectiveStatus(application: Application, logs: WorkflowLogs): string {
  if (application.status === 'closed') return 'closed'
  if (isFormEditable(application)) return 'draft'
  if (application.status === 'approved') {
    const latest = logs.filter((log) => log.action !== ACTIONS.opened).at(-1)
    if (latest?.action === ACTIONS.approved) return 'approved'
  }
  if (application.submittedAt) return application.status === 'rejected' ? 'rejected' : 'reviewing'
  return 'draft'
}

const STATUS_LABELS: Record<string, string> = {
  draft: '填寫中',
  reviewing: '審核中',
  submitted: '審核中',
  approved: '已核准',
  rejected: '已退件',
  closed: '已結案',
}

async function record(
  application: Application,
  action: Action,
  actorId: number | null,
  metadata: Record<string, unknown>,
  db: Db,
  eventTime = new Date(),
) {
  const now = new Date()
  await db.insert(schema.auditLogs).values({
    action,
    resource: resourceOf(application.id),
    metadata,
    userId: actorId,
    eventTime,
    createdAt: now,
    updatedAt: now,
  })
}

export async function recordInitialOpened(application: Application, actorId: number | null, db: Db) {
  if ((await logsOf(application, db)).some((log) => log.action === ACTIONS.opened)) return
  await record(application, ACTIONS.opened, actorId, { revisionNumber: 0 }, db)
}

export async function recordSubmitted(application: Application, actorId: number | null, db: Db) {
  const revisionNumber = revisionCount(application, await logsOf(application, db))
  if (revisionNumber > 0) await backfillFirstSubmission(application, db)
  await record(application, ACTIONS.submitted, actorId, { revisionNumber }, db)
}

export async function recordReopened(application: Application, blocks: string[], actorId: number | null, db: Db) {
  await backfillFirstSubmission(application, db)
  await backfillFirstReopening(application, db)
  const revisionNumber = revisionCount(application, await logsOf(application, db)) + 1
  await record(application, ACTIONS.reopened, actorId, { revisionNumber, blocks }, db)
}

export async function recordApproved(application: Application, actorId: number | null, db: Db) {
  await backfillFirstSubmission(application, db)
  const revisionNumber = revisionCount(application, await logsOf(application, db))
  await record(application, ACTIONS.approved, actorId, { revisionNumber }, db)
}

export async function recordApprovalRevoked(application: Application, actorId: number | null, db: Db) {
  const revisionNumber = revisionCount(application, await logsOf(application, db))
  await record(application, ACTIONS.revoked, actorId, { revisionNumber }, db)
}

const hasFirstSubmission = (logs: WorkflowLogs) =>
  logs.some((log) => log.action === ACTIONS.submitted && revisionOf(log) === 0)

/** When an application submitted before the history was recorded was first sent in. */
async function firstSubmittedAt(application: Application, logs: WorkflowLogs, db: Db): Promise<Date> {
  const requests = await db.select().from(schema.auditLogs)
    .where(eq(schema.auditLogs.resource, `api/applications/${application.id}/submit`))
    .orderBy(asc(schema.auditLogs.eventTime), asc(schema.auditLogs.id))
  const submission = requests.find((log) => {
    const status = Number((log.metadata as any)?.status ?? 0)
    return status >= 200 && status < 300
  })
  if (submission) return submission.eventTime

  const firstRevision = logs.find((log) => log.action === ACTIONS.reopened)
  return firstRevision && firstRevision.eventTime < application.submittedAt!
    ? firstRevision.eventTime
    : application.submittedAt!
}

async function backfillFirstSubmission(application: Application, db: Db) {
  if (!application.submittedAt) return
  const logs = await logsOf(application, db)
  if (hasFirstSubmission(logs)) return
  await record(application, ACTIONS.submitted, null, { revisionNumber: 0, backfilled: true }, db,
    await firstSubmittedAt(application, logs, db))
}

async function backfillFirstReopening(application: Application, db: Db) {
  if (!application.formReopenedAt) return
  if ((await logsOf(application, db)).some((log) => log.action === ACTIONS.reopened)) return
  await record(application, ACTIONS.reopened, application.formReopenedBy,
    { revisionNumber: 1, blocks: editableBlocks(application), backfilled: true }, db, application.formReopenedAt)
}

interface HistoryEvent {
  id: string
  type: string
  title: string
  description: string
  occurredAt: string
  revisionNumber: number
  blocks: string[]
  actor: { id: string; name: string } | null
}

function describe(action: string, revision: number): Pick<HistoryEvent, 'type' | 'title' | 'description'> {
  switch (action) {
    case ACTIONS.opened:
      return { type: 'initial_opened', title: '首次開放填寫', description: '活動單位表單已開放。' }
    case ACTIONS.submitted:
      return {
        type: 'submitted',
        title: revision > 0 ? `第 ${revision} 次重填送出` : '首次送出',
        description: '活動單位已送出申請資料，案件進入審核中。',
      }
    case ACTIONS.reopened:
      return { type: 'revision_reopened', title: `第 ${revision} 次退件／重填`, description: '維運單位已重新開放指定區塊。' }
    case ACTIONS.approved:
      return { type: 'approved', title: '受理完成', description: '維運單位已核准此申請案。' }
    default:
      return { type: 'approval_revoked', title: '返回審核中', description: '維運單位已取消核准，案件回到審核中。' }
  }
}

/** The timeline shown to users; steps older than the history are filled in from the application itself. */
export async function historyPayload(application: Application, db: Db = getDb()) {
  const logs = await logsOf(application, db)
  const actors = await usersById(logs.map((log) => log.userId), db)

  // `order` settles events in the same second: filled-in steps come first.
  const events: { event: HistoryEvent; order: number }[] = logs.map((log) => {
    const revision = revisionOf(log)
    const actor = log.userId === null ? undefined : actors.get(log.userId)
    return {
      order: log.id,
      event: {
        id: String(log.id),
        ...describe(log.action, revision),
        occurredAt: isoOrNull(log.eventTime)!,
        revisionNumber: revision,
        blocks: list<string>((log.metadata as any)?.blocks),
        actor: actor ? { id: String(actor.id), name: actor.name } : null,
      },
    }
  })
  const fillIn = (action: Action, at: Date, order: number, revisionNumber = 0, blocks: string[] = []) => {
    const description = describe(action, revisionNumber)
    const occurredAt = isoOrNull(at)!
    events.push({
      order,
      event: { id: `legacy-${description.type}-${occurredAt}`, ...description, occurredAt, revisionNumber, blocks, actor: null },
    })
  }

  const openedAt = application.businessVerifiedAt ?? application.createdAt
  if (openedAt && !logs.some((log) => log.action === ACTIONS.opened)) {
    fillIn(ACTIONS.opened, openedAt, -30)
  }
  if (application.submittedAt && !hasFirstSubmission(logs)) {
    fillIn(ACTIONS.submitted, await firstSubmittedAt(application, logs, db), -20)
  }
  if (application.formReopenedAt && !logs.some((log) => log.action === ACTIONS.reopened)) {
    fillIn(ACTIONS.reopened, application.formReopenedAt, -10, 1, editableBlocks(application))
  }
  events.sort((a, b) => a.event.occurredAt < b.event.occurredAt ? -1
    : a.event.occurredAt > b.event.occurredAt ? 1 : a.order - b.order)

  const status = effectiveStatus(application, logs)
  const revision = revisionCount(application, logs)
  return {
    applicationId: String(application.id),
    currentStatus: status,
    currentStatusLabel: STATUS_LABELS[status] ?? status,
    currentRevision: revision,
    currentRevisionLabel: revision > 0 ? `第 ${revision} 次重填` : '首次填寫',
    events: events.map(({ event }) => event),
  }
}

/** Sets updated_at, so lists sorted by last change pick the application up. */
export async function touchApplication(applicationId: number, db: Db) {
  await db.update(schema.applications).set({ updatedAt: new Date() }).where(eq(schema.applications.id, applicationId))
}
