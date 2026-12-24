import { and, eq, gte, lte, type SQL } from 'drizzle-orm'
import type { MySqlColumn, MySqlTable } from 'drizzle-orm/mysql-core'
import { getDb } from '@vms/core'
import type { Db } from '../utils/db'
import { queryInput } from '../utils/input'
import { toDateOnly } from '../utils/taipeiTime'
import { validate } from '../utils/validation'
import type { H3Event } from 'h3'

/** Tables with one record per day. */

type DatedTable = MySqlTable & { id: MySqlColumn; date: MySqlColumn }

export interface DateFilters {
  date: string | null
  startDate: string | null
  endDate: string | null
}

/** ?date=, or ?startDate= and/or ?endDate=. */
export async function dateFilters(event: H3Event): Promise<DateFilters> {
  const input = await validate(queryInput(event), {
    date: 'nullable|date',
    startDate: 'nullable|date',
    endDate: 'nullable|date|after_or_equal:startDate',
  })
  return { date: toDateOnly(input.date), startDate: toDateOnly(input.startDate), endDate: toDateOnly(input.endDate) }
}

export function dateCondition(column: MySqlColumn, { date, startDate, endDate }: DateFilters): SQL | undefined {
  if (date) return eq(column, date)
  return and(startDate ? gte(column, startDate) : undefined, endDate ? lte(column, endDate) : undefined)
}

/** Creates or replaces the record of a day. */
export async function saveForDate(table: DatedTable, date: string, values: Record<string, unknown>, db: Db = getDb()) {
  const find = async () => (await db.select({ id: table.id }).from(table).where(eq(table.date, date)))[0]?.id as number | undefined
  const existing = await find()
  const now = new Date()
  // Two people may save the same new day at once: the later one updates.
  await db.insert(table)
    .values({ ...values, date, createdAt: now, updatedAt: now } as any)
    .onDuplicateKeyUpdate({ set: { ...values, updatedAt: now } as any })
  return { id: existing ?? (await find())!, created: existing === undefined }
}
