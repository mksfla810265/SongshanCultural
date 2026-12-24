import { and, asc, eq, inArray } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import type { Db } from '../utils/db'
import { httpError } from '../utils/errors'
import { isoOrNull } from '../utils/taipeiTime'
import { groupBy } from '../utils/values'
import { usersById, type User } from './applications'
import { personPayload } from './people'

/** Which operations staff handle a case. */

export interface Assignment {
  row: typeof schema.applicationAssignments.$inferSelect
  assignee: User | null
  assigner: User | null
}

/** Only operations hands out cases; the parameter is what the page sends. */
export function requireOperationsDepartment(department: unknown) {
  if (department !== 'operations') throw httpError(422, 'Invalid department.')
}

/** The operations assignments of several cases, oldest first. */
export async function assignmentsByApplication(ids: readonly number[], db: Db = getDb()): Promise<Map<number, Assignment[]>> {
  if (ids.length === 0) return new Map()
  const table = schema.applicationAssignments
  const rows = await db.select().from(table)
    .where(and(inArray(table.applicationId, [...ids]), eq(table.department, 'operations')))
    .orderBy(asc(table.id))
  const users = await usersById(rows.flatMap((row) => [row.assigneeId, row.assignedBy]), db)
  return groupBy(rows.map((row) => ({
    row,
    assignee: users.get(row.assigneeId) ?? null,
    assigner: users.get(row.assignedBy ?? 0) ?? null,
  })), ({ row }) => row.applicationId)
}

export function assignmentPayload({ row, assignee, assigner }: Assignment) {
  return {
    id: String(row.id),
    department: row.department,
    applicationId: String(row.applicationId),
    assignee: personPayload(assignee),
    assigner: personPayload(assigner),
    assignedAt: isoOrNull(row.assignedAt),
  }
}
