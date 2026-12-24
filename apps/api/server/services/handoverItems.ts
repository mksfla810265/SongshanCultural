import { and, asc, desc, eq, gte, inArray, lte, type SQL } from 'drizzle-orm'
import { getDb, retentionEnded, schema } from '@vms/core'
import type { Db } from '../utils/db'
import type { SessionUser } from '../utils/authUser'
import { validationError } from '../utils/errors'
import type { Input } from '../utils/input'
import { isoOrNull } from '../utils/taipeiTime'
import { validate, type RuleSet } from '../utils/validation'
import { groupBy, list } from '../utils/values'
import { usersById, type User } from './applications'
import { filesById, missingFileIds, photoRules, requireImages, type UploadedFile } from './attachments'
import { authorPayload } from './people'

/** Notes venue operations staff leave for the next shift: a titled group per topic, with a thread of messages. */

type Message = typeof schema.venueOpsHandoverMessages.$inferSelect

const groups = schema.venueOpsHandoverGroups
const messages = schema.venueOpsHandoverMessages

/** Validates a message together with any `rules` for the rest of the form. */
export async function handoverMessageInput(input: Input, db: Db, rules: RuleSet = {}) {
  const payload = await validate(input, { ...rules, message: 'nullable|string|max:2000', ...photoRules('photoFileIds', 6, db) })
  const photoFileIds = list<string>(payload.photoFileIds)
  if (!payload.message && photoFileIds.length === 0) {
    throw validationError({ message: ['請輸入交接內容或上傳至少一張照片。'] })
  }
  await requireImages(photoFileIds, '附件只能使用圖片檔案。', db)
  return { payload, message: { message: (payload.message ?? null) as string | null, photoFileIds } }
}

const author = (users: ReadonlyMap<number, User>, id: number | null) => authorPayload(users.get(id ?? 0), '已停用帳號')

function messagePayload(
  row: Message,
  users: ReadonlyMap<number, User>,
  files: ReadonlyMap<string, UploadedFile>,
  viewer: SessionUser,
) {
  const photoFileIds = list<string>(row.photoFileIds)
  return {
    id: String(row.id),
    message: row.message,
    photoFileIds,
    missingPhotoFileIds: missingFileIds(photoFileIds, files),
    creator: author(users, row.createdBy),
    canEdit: viewer.id === row.createdBy || viewer.roles.includes('admin'),
    createdAt: isoOrNull(row.createdAt),
    updatedAt: isoOrNull(row.updatedAt),
  }
}

export async function handoverMessagePayload(id: number, viewer: SessionUser, db: Db) {
  const [row] = await db.select().from(messages).where(eq(messages.id, id))
  return messagePayload(row!, await usersById([row!.createdBy], db), await filesById(list(row!.photoFileIds), db), viewer)
}

async function groupPayloads(condition: SQL | undefined, viewer: SessionUser, db: Db) {
  const rows = await db.select().from(groups).where(condition)
    .orderBy(desc(groups.handoverDate), desc(groups.createdAt), desc(groups.id))
  const thread = rows.length === 0
    ? []
    : await db.select().from(messages)
      .where(inArray(messages.venueOpsHandoverGroupId, rows.map((row) => row.id)))
      .orderBy(asc(messages.createdAt), asc(messages.id))
  const byGroup = groupBy(thread, (row) => row.venueOpsHandoverGroupId)
  const users = await usersById([...rows, ...thread].map((row) => row.createdBy), db)
  const files = await filesById(thread.flatMap((row) => list(row.photoFileIds)), db)

  return rows.map((row) => ({
    id: String(row.id),
    handoverDate: row.handoverDate,
    photosExpired: retentionEnded(row.createdAt),
    title: row.title,
    creator: author(users, row.createdBy),
    messages: (byGroup.get(row.id) ?? []).map((message) => messagePayload(message, users, files, viewer)),
    createdAt: isoOrNull(row.createdAt),
    updatedAt: isoOrNull(row.updatedAt),
  }))
}

export function handoverGroupsPayload(startDate: string, endDate: string, viewer: SessionUser) {
  return groupPayloads(and(gte(groups.handoverDate, startDate), lte(groups.handoverDate, endDate)), viewer, getDb())
}

export async function handoverGroupPayload(id: number, viewer: SessionUser, db: Db) {
  return (await groupPayloads(eq(groups.id, id), viewer, db))[0]!
}
