import { and, asc, eq, getTableColumns, isNotNull, or, sql } from 'drizzle-orm'
import type { MySqlColumn } from 'drizzle-orm/mysql-core'
import type { Db } from './db/client.ts'
import * as schema from './db/schema.ts'

/**
 * Which uploaded files the records refer to. Columns named `…_file_id` hold one
 * id, `…_file_ids` a JSON list; safety inspections keep their photo ids inside
 * a JSON document. A file missing from here counts as unused and is deleted in
 * the end, so a new table with file columns must be added (a test checks this).
 */

/**
 * Named lock held while references to files are checked and saved, and while
 * files are deleted, so no file is deleted just as a record starts using it.
 */
export const ATTACHMENT_LOCK = 'vms:attachment-references'

/** Tables of a case with file columns, in the order the files are listed. */
const CASE_TABLES = [
  schema.applicationBasicInfos,
  schema.applicationVenueLayouts,
  schema.applicationInsurances,
  schema.applicationActivityFlows,
  schema.applicationElectricities,
  schema.applicationFireProtections,
  schema.applicationOutdoors,
  schema.venueOpsMeetings,
  schema.activityAnomalies,
]

/** Every table with file columns that is read here. */
export const FILE_TABLES = [...CASE_TABLES, schema.activityAnomalyComments, schema.venueOpsHandoverMessages]

export function fileColumns(table: Parameters<typeof getTableColumns>[0]): Record<string, MySqlColumn> {
  return Object.fromEntries(Object.entries(getTableColumns(table) as Record<string, MySqlColumn>)
    .filter(([, column]) => /_file_ids?$/.test(column.name)))
}

const isFileId = (value: unknown): value is string => typeof value === 'string' && value !== ''

/** The ids of the files each case refers to, for one case or for all of them. */
export async function fileIdsByCase(db: Db, applicationId?: number): Promise<Map<number, Set<string>>> {
  const found = new Map<number, Set<string>>()
  const collect = (id: number, values: readonly unknown[]) => {
    let ids = found.get(id)
    if (!ids) found.set(id, ids = new Set())
    for (const value of values.flat()) if (isFileId(value)) ids.add(value)
  }
  const ofCase = (column: MySqlColumn) => (applicationId === undefined ? undefined : eq(column, applicationId))

  // One at a time: `db` may be a transaction, which has a single connection.
  for (const table of CASE_TABLES) {
    const columns = fileColumns(table)
    const rows = await db.select({ ...columns, applicationId: table.applicationId }).from(table)
      .where(and(ofCase(table.applicationId), or(...Object.values(columns).map((column) => isNotNull(column)))))
      .orderBy(asc(table.id))
    for (const { applicationId: id, ...ids } of rows) collect(id as number, Object.values(ids))
  }

  const comments = schema.activityAnomalyComments
  const anomalies = schema.activityAnomalies
  for (const row of await db.select({ id: anomalies.applicationId, photos: comments.photoFileIds }).from(comments)
    .innerJoin(anomalies, eq(anomalies.id, comments.activityAnomalyId))
    .where(and(ofCase(anomalies.applicationId), isNotNull(comments.photoFileIds)))
    .orderBy(asc(comments.id))) {
    collect(row.id, row.photos ?? [])
  }

  // Only the photo list: the rest of the document holds signature images.
  const inspections = schema.venueOpsSafeties
  const photos = sql<string | null>`JSON_EXTRACT(${inspections.failureReasons}, '$.photoFileIds')`
  for (const row of await db.select({ id: inspections.applicationId, photos }).from(inspections)
    .where(and(ofCase(inspections.applicationId), sql`${photos} IS NOT NULL`))
    .orderBy(asc(inspections.id))) {
    collect(row.id, [JSON.parse(row.photos!)])
  }
  return found
}

/** The photos of every handover message, with when its group was created. */
export async function handoverFileIds(db: Db): Promise<{ fileIds: string[]; createdAt: Date | null }[]> {
  const messages = schema.venueOpsHandoverMessages
  const groups = schema.venueOpsHandoverGroups
  const rows = await db.select({ photos: messages.photoFileIds, createdAt: groups.createdAt }).from(messages)
    .innerJoin(groups, eq(groups.id, messages.venueOpsHandoverGroupId))
    .where(isNotNull(messages.photoFileIds))
  return rows.map((row) => ({ fileIds: (row.photos ?? []).filter(isFileId), createdAt: row.createdAt }))
}
