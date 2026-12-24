import { asc, desc, eq, inArray } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import type { Db } from '../utils/db'
import { hasAnyRole, type SessionUser } from '../utils/authUser'
import { forbidden, notFound, validationError } from '../utils/errors'
import { toId, type Input } from '../utils/input'
import { isoOrNull, toDateOnly } from '../utils/taipeiTime'
import { validate } from '../utils/validation'
import { groupBy, list } from '../utils/values'
import { normalizeVenueIds, venueName } from '../utils/venueCatalog'
import { venueIdsOf, type Application, type BasicInfo } from './applicationForm'
import { basicInfoOf, usersById, type User } from './applications'
import { photoRules, requireImages } from './attachments'
import { worksOnCase } from './caseAccess'
import { authorPayload } from './people'

/** Anomalies noted during an activity, each with a thread of comments. */

export type Anomaly = typeof schema.activityAnomalies.$inferSelect
export type AnomalyComment = typeof schema.activityAnomalyComments.$inferSelect

const IMAGES_ONLY = '異常紀錄僅允許上傳圖片'

/** Security and electrical staff see every activity; operations and venue operations the ones they work on. */
export async function requireAnomalyAccess(user: SessionUser, applicationId: number, db: Db, { reading = false } = {}) {
  if (hasAnyRole(user, ['operations_manager', 'security', 'electrical', ...(reading ? ['business'] : [])])) return
  if (await worksOnCase(user, applicationId, db)) return
  throw forbidden('目前帳號未被授權存取此活動的異常紀錄。')
}

function canEdit(user: SessionUser, createdBy: number | null): boolean {
  return user.roles.includes('admin')
    || (user.id === createdBy && hasAnyRole(user, ['operations', 'venue_ops', 'security', 'electrical']))
}

export function requireAuthor(user: SessionUser, createdBy: number | null) {
  if (!canEdit(user, createdBy)) throw forbidden('只能編輯自己建立的內容')
}

/** The anomaly named in the URL, which must belong to the activity named there. */
export async function requireAnomaly(applicationId: number, id: unknown, db: Db): Promise<Anomaly> {
  const [row] = await db.select().from(schema.activityAnomalies).where(eq(schema.activityAnomalies.id, toId(id) ?? 0))
  if (row?.applicationId !== applicationId) throw notFound()
  return row
}

export async function requireAnomalyComment(anomalyId: number, id: unknown, db: Db): Promise<AnomalyComment> {
  const [row] = await db.select().from(schema.activityAnomalyComments).where(eq(schema.activityAnomalyComments.id, toId(id) ?? 0))
  if (row?.activityAnomalyId !== anomalyId) throw notFound()
  return row
}

function activityVenues(basicInfo: BasicInfo | null) {
  return normalizeVenueIds(venueIdsOf(basicInfo)).map((id) => ({ id, name: venueName(id) ?? id }))
}

/** The columns of an anomaly from the form. */
export async function anomalyInput(applicationId: number, input: Input, db: Db) {
  const locations = [...activityVenues(await basicInfoOf(applicationId, db)).map((venue) => venue.name), '其他']
  const payload = await validate(input, {
    occurredOn: 'required|date',
    occurredTime: ['required', 'date_format:H:i', 'regex:/^\\d{2}:[0-5][05]$/'],
    subject: 'required|string|max:255',
    location: ['required', 'string', (value, fail) => {
      if (!locations.includes(value)) fail('請選擇活動已申請的場地或其他')
    }],
    description: 'required|string|max:5000',
    ...photoRules('photoFileIds', 6, db),
  }, {
    'occurredTime.regex': '發生時間的分鐘必須以 5 分鐘為單位',
  })
  const photoFileIds = list<string>(payload.photoFileIds)
  await requireImages(photoFileIds, IMAGES_ONLY, db)
  return {
    occurredOn: toDateOnly(payload.occurredOn)!,
    occurredTime: payload.occurredTime as string,
    subject: payload.subject as string,
    location: payload.location as string,
    description: payload.description as string,
    photoFileIds,
  }
}

/** The columns of a comment from the form. */
export async function anomalyCommentInput(input: Input, db: Db) {
  const payload = await validate(input, { message: 'nullable|string|max:2000', ...photoRules('photoFileIds', 4, db) })
  const photoFileIds = list<string>(payload.photoFileIds)
  if (!payload.message && photoFileIds.length === 0) {
    throw validationError({ message: ['請輸入留言內容或上傳至少一張照片'] })
  }
  await requireImages(photoFileIds, IMAGES_ONLY, db)
  return { message: (payload.message ?? null) as string | null, photoFileIds }
}

const author = (users: ReadonlyMap<number, User>, id: number | null) => authorPayload(users.get(id ?? 0), '已刪除使用者')

function commentPayload(comment: AnomalyComment, users: ReadonlyMap<number, User>, viewer: SessionUser) {
  return {
    id: String(comment.id),
    message: comment.message,
    photoFileIds: list(comment.photoFileIds),
    creator: author(users, comment.createdBy),
    canEdit: canEdit(viewer, comment.createdBy),
    createdAt: isoOrNull(comment.createdAt),
    updatedAt: isoOrNull(comment.updatedAt),
  }
}

export async function anomalyCommentPayload(id: number, viewer: SessionUser, db: Db) {
  const [comment] = await db.select().from(schema.activityAnomalyComments).where(eq(schema.activityAnomalyComments.id, id))
  return commentPayload(comment!, await usersById([comment!.createdBy], db), viewer)
}

async function anomalyPayloads(anomalies: Anomaly[], viewer: SessionUser, db: Db) {
  const comments = anomalies.length === 0
    ? []
    : await db.select().from(schema.activityAnomalyComments)
      .where(inArray(schema.activityAnomalyComments.activityAnomalyId, anomalies.map((row) => row.id)))
      .orderBy(asc(schema.activityAnomalyComments.createdAt), asc(schema.activityAnomalyComments.id))
  const commentsById = groupBy(comments, (comment) => comment.activityAnomalyId)
  const users = await usersById([...anomalies, ...comments].map((row) => row.createdBy), db)
  return anomalies.map((row) => ({
    id: String(row.id),
    occurredOn: row.occurredOn,
    occurredTime: row.occurredTime.slice(0, 5),
    subject: row.subject,
    location: row.location,
    description: row.description,
    photoFileIds: list(row.photoFileIds),
    creator: author(users, row.createdBy),
    comments: (commentsById.get(row.id) ?? []).map((comment) => commentPayload(comment, users, viewer)),
    canEdit: canEdit(viewer, row.createdBy),
    createdAt: isoOrNull(row.createdAt),
    updatedAt: isoOrNull(row.updatedAt),
  }))
}

export async function anomalyPayload(id: number, viewer: SessionUser, db: Db) {
  const rows = await db.select().from(schema.activityAnomalies).where(eq(schema.activityAnomalies.id, id))
  return (await anomalyPayloads(rows, viewer, db))[0]!
}

/** An activity's anomalies, latest first. */
export async function anomaliesPayload(application: Application, viewer: SessionUser, db: Db = getDb()) {
  const basicInfo = await basicInfoOf(application.id, db)
  const table = schema.activityAnomalies
  const rows = await db.select().from(table)
    .where(eq(table.applicationId, application.id))
    .orderBy(desc(table.occurredOn), desc(table.occurredTime), desc(table.id))
  return {
    activity: {
      id: String(application.id),
      name: basicInfo?.activityName ?? null,
      organizationName: basicInfo?.organizationName ?? null,
      venues: activityVenues(basicInfo),
    },
    records: await anomalyPayloads(rows, viewer, db),
  }
}
