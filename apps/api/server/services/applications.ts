import { and, eq, inArray, type SQL } from 'drizzle-orm'
import type { MySqlTable } from 'drizzle-orm/mysql-core'
import { getDb, schema } from '@vms/core'
import type { Db } from '../utils/db'
import { forbidden, notFound } from '../utils/errors'
import { toId } from '../utils/input'
import { hasAnyRole, type SessionUser } from '../utils/authUser'
import { SECTION_KEYS, SECTION_TABLES, type Application, type BasicInfo, type SectionKey, type Sections } from './applicationForm'

/** Loading applications and what belongs to them. */

export type CaseClosure = typeof schema.caseClosures.$inferSelect
export type User = typeof schema.users.$inferSelect

export async function findApplication(id: unknown, db: Db = getDb(), { lock = false } = {}): Promise<Application | null> {
  const key = toId(id)
  if (key === null) return null
  const query = db.select().from(schema.applications).where(eq(schema.applications.id, key))
  const [row] = lock ? await query.for('update') : await query
  return row ?? null
}

export async function requireApplication(id: unknown, db: Db = getDb()): Promise<Application> {
  const application = await findApplication(id, db)
  if (!application) throw notFound()
  return application
}

type Owned = { applicationId: number }

/** Rows of a 1:1 table, keyed by application id. */
export async function rowsByApplication<T extends MySqlTable>(
  table: T,
  ids: readonly number[],
  db: Db = getDb(),
): Promise<Map<number, T['$inferSelect']>> {
  if (ids.length === 0) return new Map()
  const rows = await db.select().from(table as MySqlTable)
    .where(inArray((table as any).applicationId, [...ids])) as (T['$inferSelect'] & Owned)[]
  return new Map(rows.map((row) => [row.applicationId, row]))
}

export function basicInfosOf(ids: readonly number[], db: Db = getDb()): Promise<Map<number, BasicInfo>> {
  return rowsByApplication(schema.applicationBasicInfos, ids, db)
}

export async function basicInfoOf(applicationId: number, db: Db = getDb()): Promise<BasicInfo | null> {
  return (await basicInfosOf([applicationId], db)).get(applicationId) ?? null
}

/** Every requested section of several applications, with one query per section. */
export async function sectionsOf(
  ids: readonly number[],
  db: Db = getDb(),
  keys: readonly SectionKey[] = SECTION_KEYS,
): Promise<Map<number, Sections>> {
  const result = new Map(ids.map((id) => [id, Object.fromEntries(SECTION_KEYS.map((key) => [key, null])) as unknown as Sections]))
  // One at a time: `db` may be a transaction, which has a single connection.
  for (const key of keys) {
    for (const [id, row] of await rowsByApplication(SECTION_TABLES[key], ids, db)) {
      (result.get(id) as Record<string, unknown>)[key] = row
    }
  }
  return result
}

export async function usersById(ids: readonly (number | null | undefined)[], db: Db = getDb()): Promise<Map<number, User>> {
  const wanted = [...new Set(ids.filter((id): id is number => typeof id === 'number'))]
  if (wanted.length === 0) return new Map()
  const rows = await db.select().from(schema.users).where(inArray(schema.users.id, wanted))
  return new Map(rows.map((row) => [row.id, row]))
}

export async function caseClosureOf(applicationId: number, db: Db = getDb()): Promise<CaseClosure | null> {
  return (await rowsByApplication(schema.caseClosures, [applicationId], db)).get(applicationId) ?? null
}

/** Whether operations staff have been assigned to the case; with a user id, whether that person is. */
export async function isAssignedToOperations(applicationId: number, userId?: number, db: Db = getDb()): Promise<boolean> {
  const conditions: SQL[] = [
    eq(schema.applicationAssignments.applicationId, applicationId),
    eq(schema.applicationAssignments.department, 'operations'),
  ]
  if (userId !== undefined) conditions.push(eq(schema.applicationAssignments.assigneeId, userId))
  const [row] = await db.select({ id: schema.applicationAssignments.id })
    .from(schema.applicationAssignments).where(and(...conditions)).limit(1)
  return row !== undefined
}

/**
 * Who may open an application through the applicant-facing endpoints: its
 * owner, admin, operations managers and business; operations staff when
 * assigned; venue operations once operations staff have been assigned.
 */
export async function requireReadableApplication(
  id: unknown,
  user: SessionUser,
  db: Db = getDb(),
): Promise<Application> {
  const application = await requireApplication(id, db)
  const has = (role: string) => user.roles.includes(role)

  if (hasAnyRole(user, ['business', 'operations_manager'])) return application
  if (has('applicant') && application.applicantId === user.id) return application
  if (has('operations_staff') && await isAssignedToOperations(application.id, user.id, db)) return application
  if (has('venue_ops') && await isAssignedToOperations(application.id, undefined, db)) return application

  throw forbidden('無權存取此申請案')
}
