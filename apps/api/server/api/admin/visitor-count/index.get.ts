import { defineEventHandler } from 'h3'
import { asc } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { ALL_DEPARTMENTS, requireEventRoles } from '../../../utils/authorization'
import { dateCondition, dateFilters } from '../../../services/datedRecords'

/** GET /api/admin/visitor-count: a list, or with ?date= that day's record ([] when there is none). */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ALL_DEPARTMENTS)
  const filters = await dateFilters(event)
  const table = schema.visitorCounts
  const rows = (await getDb().select().from(table).where(dateCondition(table.date, filters)).orderBy(asc(table.date)))
    .map((row) => ({ id: String(row.id), date: row.date, totalCount: row.totalCount, notes: row.notes }))
  return filters.date ? rows[0] ?? [] : rows
})
