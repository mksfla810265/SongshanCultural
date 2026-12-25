import { and, asc, desc, eq, getTableColumns, inArray, type SQL } from 'drizzle-orm'
import { CASE_HISTORY_PREFIX, closedAt, getDb, loadSignatureImages, schema } from '@vms/core'
import type { SessionUser } from '../utils/authUser'
import { addDays, isoOrNull, taipeiDate } from '../utils/taipeiTime'
import type { Db } from '../utils/db'
import { groupBy, pick } from '../utils/values'
import { venueName } from '../utils/venueCatalog'
import { venueIdsOf, type Application, type BasicInfo } from './applicationForm'
import { basicInfosOf, rowsByApplication, usersById, type User } from './applications'
import { assignmentPayload, assignmentsByApplication } from './assignments'
import {
  allowedTransitions, canReopen, closureStatus, currentStatusName, reopenUntil, type Approval, type ClosureCase,
  type ClosureStatus,
} from './caseClosureStatus'
import { caseSummary } from './caseClosureSummary'
import { retentionPayload } from './caseRetention'
import { APPROVAL_LEVELS } from './caseWrites'

/** The closure of cases as the operations pages show it. */

interface ClosureRecord extends ClosureCase {
  basicInfo: BasicInfo | null
  creator: User | null
}

export async function approvalsOf(closureIds: readonly number[], db: Db): Promise<Map<number, Approval[]>> {
  if (closureIds.length === 0) return new Map()
  const table = schema.caseClosureApprovals
  const rows = await db.select().from(table).where(inArray(table.caseClosureId, [...closureIds]))
  return groupBy(rows, (row) => row.caseClosureId)
}

export async function loadClosureCases(applications: readonly Application[], db: Db = getDb()): Promise<ClosureCase[]> {
  const ids = applications.map((application) => application.id)
  const closures = await rowsByApplication(schema.caseClosures, ids, db)
  const approvals = await approvalsOf([...closures.values()].map((closure) => closure.id), db)
  const assignments = await assignmentsByApplication(ids, db)
  return applications.map((application) => {
    const closure = closures.get(application.id) ?? null
    return {
      application,
      closure,
      approvals: approvals.get(closure?.id ?? 0) ?? [],
      assignments: assignments.get(application.id) ?? [],
    }
  })
}

async function loadRecords(applications: readonly Application[]): Promise<ClosureRecord[]> {
  const cases = await loadClosureCases(applications)
  const basicInfos = await basicInfosOf(applications.map((application) => application.id))
  const creators = await usersById(applications.map((application) => application.createdBy))
  return cases.map((item) => ({
    ...item,
    basicInfo: basicInfos.get(item.application.id) ?? null,
    creator: creators.get(item.application.createdBy ?? 0) ?? null,
  }))
}

function periodOf(basicInfo: BasicInfo | null): string | null {
  return basicInfo && `${basicInfo.activityStartDate ?? ''} ~ ${basicInfo.activityEndDate ?? ''}`
}

function activityFields(basicInfo: BasicInfo | null) {
  const venueIds = venueIdsOf(basicInfo)
  return {
    businessContacts: basicInfo?.businessContacts ?? [],
    primaryContact: basicInfo?.primaryContact ?? null,
    venueIds,
    venueName: [...new Set(venueIds.map((id) => venueName(id) ?? id))].join('、') || null,
    venueApplicationDates: basicInfo?.venueApplicationDates ?? [],
    moveInStartDate: basicInfo?.moveInStartDate ?? null,
    moveInEndDate: basicInfo?.moveInEndDate ?? null,
    activityStartDate: basicInfo?.activityStartDate ?? null,
    activityEndDate: basicInfo?.activityEndDate ?? null,
    moveOutStartDate: basicInfo?.moveOutStartDate ?? null,
    moveOutEndDate: basicInfo?.moveOutEndDate ?? null,
  }
}

function handlerFields({ creator, assignments }: ClosureRecord) {
  const payloads = assignments.map(assignmentPayload)
  return { businessHandlerName: creator?.name ?? null, assignment: payloads[0] ?? null, assignments: payloads }
}

function reopenState({ closure }: ClosureRecord): string {
  if (currentStatusName(closure?.status ?? '') !== 'completed') return 'not-closed'
  return canReopen(closure) ? 'reopenable' : 'expired'
}

function summaryPayload(record: ClosureRecord, user: SessionUser) {
  const { application, basicInfo, closure, approvals } = record
  const reopenDeadline = reopenUntil(closure)
  return {
    id: String(application.id),
    activityId: String(application.id),
    activityName: basicInfo?.activityName ?? null,
    organizationName: basicInfo?.organizationName ?? null,
    activityPeriod: periodOf(basicInfo),
    ...activityFields(basicInfo),
    secondaryContact: basicInfo?.secondaryContact ?? null,
    phoneList: basicInfo?.phoneList ?? [],
    activityType: basicInfo?.activityType ?? null,
    admissionType: basicInfo?.admissionType ?? null,
    activityDescription: basicInfo?.activityDescription ?? null,
    applicationStatus: application.status,
    closureDueDate: basicInfo?.moveOutEndDate ? addDays(basicInfo.moveOutEndDate, 4) : null,
    closureStatus: closureStatus(record),
    closedAt: isoOrNull(closedAt(closure)),
    allowedClosureTransitions: allowedTransitions(record, user),
    canReopen: canReopen(closure),
    reopenUntil: reopenDeadline && taipeiDate(reopenDeadline),
    reopenUntilAt: isoOrNull(reopenDeadline),
    reopenState: reopenState(record),
    ...retentionPayload(closure),
    evaluationNotes: closure?.evaluationNotes ?? null,
    timestamp: isoOrNull(closure?.timestamp),
    approvalChain: APPROVAL_LEVELS.map((level) => {
      const approval = approvals.find((row) => row.level === level)
      return {
        role: level,
        approved: approval?.approved ?? false,
        approver: approval?.approver ?? null,
        comment: approval?.comment ?? null,
        timestamp: isoOrNull(approval?.timestamp),
      }
    }),
    ...handlerFields(record),
  }
}

/** The cases that meet the conditions, last changed first. */
export async function closureList(conditions: (SQL | undefined)[], user: SessionUser) {
  const table = schema.applications
  const applications = await getDb().select(getTableColumns(table)).from(table)
    .leftJoin(schema.caseClosures, eq(schema.caseClosures.applicationId, table.id))
    .where(and(...conditions))
    .orderBy(desc(table.updatedAt), desc(table.id))
  return (await loadRecords(applications)).map((record) => summaryPayload(record, user))
}

const ARCHIVE_FIELDS = [
  'id', 'activityName', 'organizationName', 'venueIds', 'venueName', 'venueApplicationDates', 'moveInStartDate',
  'moveInEndDate', 'activityStartDate', 'activityEndDate', 'moveOutStartDate', 'moveOutEndDate', 'applicationStatus',
  'closureStatus', 'closedAt', 'allowedClosureTransitions', 'canReopen', 'reopenUntil', 'reopenUntilAt', 'reopenState',
  'attachmentsPurgeAt', 'attachmentsPurgedAt', 'attachmentsPurged', 'businessHandlerName', 'assignment', 'assignments',
]

/** The closed cases, for downloading their files. */
export async function archiveList(user: SessionUser) {
  return (await closureList([eq(schema.applications.status, 'closed')], user)).map((item) => pick(item, ARCHIVE_FIELDS))
}

const HISTORY: Record<string, { label: string; description: string }> = {
  submitted: { label: '送呈管理人', description: '承辦人員已完成案件彙整，送交管理人審核。' },
  returned: { label: '退回承辦人員', description: '管理人將案件退回承辦人員繼續處理。' },
  completed: { label: '案件結案', description: '管理人確認案件內容後完成結案。' },
  reopened: { label: '解除結案', description: '已解除結案，案件回到管理人階段繼續處理。' },
}

const historyResource = (applicationId: number) => `application:${applicationId}:case-closure`

export interface ClosureChange {
  from: ClosureStatus
  to: ClosureStatus
  note: string | null
  user: SessionUser
  ip: string | null
  userAgent: string | null
}

/** Records a change of status; the attempt counts as nothing when it has no step of its own. */
export async function recordClosureChange(applicationId: number, change: ClosureChange, db: Db) {
  const { from, to, note, user, ip, userAgent } = change
  const action = from === 'completed' && to !== 'completed'
    ? 'reopened'
    : ({ completed: 'completed', 'review-handler': 'returned', 'review-manager': 'submitted', pending: null } as const)[to]
  if (!action) return
  const now = new Date()
  await db.insert(schema.auditLogs).values({
    action: CASE_HISTORY_PREFIX + action,
    resource: historyResource(applicationId),
    metadata: { fromStatus: from, toStatus: to, actorName: user.name, actorRole: user.role, note: note?.trim() || null },
    userId: user.id,
    ipAddress: ip,
    userAgent: userAgent?.slice(0, 255) ?? null,
    eventTime: now,
    createdAt: now,
    updatedAt: now,
  })
}

async function historyPayload({ application, closure, assignments }: ClosureRecord) {
  const table = schema.auditLogs
  const logs = await getDb().select().from(table)
    .where(and(
      eq(table.resource, historyResource(application.id)),
      inArray(table.action, Object.keys(HISTORY).map((action) => CASE_HISTORY_PREFIX + action)),
    ))
    .orderBy(asc(table.eventTime), asc(table.id))
  const users = await usersById([...logs.map((log) => log.userId), closure?.statusOverriddenBy])

  const events = logs.map((log) => {
    const metadata = (log.metadata ?? {}) as Record<string, string | null | undefined>
    const user = users.get(log.userId ?? 0)
    const action = log.action.slice(CASE_HISTORY_PREFIX.length)
    return {
      id: String(log.id),
      action,
      ...HISTORY[action]!,
      fromStatus: metadata.fromStatus ?? null,
      toStatus: metadata.toStatus ?? null,
      actorName: metadata.actorName ?? user?.name ?? null,
      actorRole: metadata.actorRole ?? user?.role ?? null,
      note: metadata.note ?? null,
      occurredAt: isoOrNull(log.eventTime),
    }
  })

  const status = currentStatusName(closure?.status ?? '')
  if (events.length === 0 && closure?.statusOverriddenAt && status !== 'pending') {
    // Changed before steps were recorded: only the last one is known.
    const action = { completed: 'completed', 'review-manager': 'submitted', 'review-handler': 'returned' }[status]
    const user = users.get(closure.statusOverriddenBy ?? 0)
    if (action) {
      events.push({
        id: `legacy-${closure.id}`,
        action,
        ...HISTORY[action]!,
        fromStatus: null,
        toStatus: status,
        actorName: user?.name ?? null,
        actorRole: user?.role ?? null,
        note: null,
        occurredAt: isoOrNull(closure.statusOverriddenAt),
      })
    }
  }

  const first = [...assignments].sort((a, b) => (a.row.assignedAt?.getTime() ?? 0) - (b.row.assignedAt?.getTime() ?? 0))[0]
  if (first) {
    events.push({
      id: `started-${first.row.id}`,
      action: 'started',
      label: '進入結案作業',
      description: first.assignee
        ? `案件已指派給 ${first.assignee.name}，開始進行結案作業。`
        : '案件已進入結案作業流程。',
      fromStatus: null,
      toStatus: 'review-handler',
      actorName: first.assigner?.name ?? '系統',
      actorRole: first.assigner?.role ?? null,
      note: null,
      occurredAt: isoOrNull(first.row.assignedAt ?? first.row.createdAt),
    })
  }
  return events.sort((a, b) => Date.parse(a.occurredAt ?? '') - Date.parse(b.occurredAt ?? '')
    || Number(b.action === 'started') - Number(a.action === 'started'))
}

export async function closureDetail(application: Application, user: SessionUser) {
  const [record] = await loadRecords([application])
  const { closure } = record!
  if (closure) await loadSignatureImages(getDb(), 'closure', [closure])
  return {
    ...summaryPayload(record!, user),
    actualUsageTime: closure?.actualUsageTime ?? null,
    additionalACTime: closure?.additionalAcTime ?? null,
    extraGarbageBags: closure?.extraGarbageBags ?? null,
    violations: closure?.violations ?? [],
    applicantSignature: closure?.applicantSignature ?? null,
    signatureSavedAt: { applicant: isoOrNull(closure?.applicantSignedAt) },
    caseSummary: (await caseSummary(application)).sections,
    closureHistory: await historyPayload(record!),
  }
}

/** What the printed closure record contains. */
export async function closurePrintout(application: Application) {
  const [record] = await loadRecords([application])
  const { basicInfo, closure, assignments } = record!
  const { chargeTotals: { purchaseQuantity, returnQuantity }, sections } = await caseSummary(application)
  const handler = assignments[0]?.assignee
  return {
    activity: {
      id: String(application.id),
      name: basicInfo?.activityName ?? null,
      organizationName: basicInfo?.organizationName ?? null,
      ...activityFields(basicInfo),
      period: periodOf(basicInfo),
    },
    ...handlerFields(record!),
    garbageBags: {
      purchased: purchaseQuantity,
      returned: returnQuantity,
      used: Math.max(0, purchaseQuantity - returnQuantity),
    },
    caseSummary: sections,
    closure: {
      status: closureStatus(record!),
      evaluationNotes: closure?.evaluationNotes ?? null,
      recordedAt: isoOrNull(closure?.timestamp),
      history: await historyPayload(record!),
    },
    handler: handler ? { id: String(handler.id), name: handler.name, role: handler.role } : null,
  }
}
