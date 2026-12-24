import { defineEventHandler } from 'h3'
import { asc } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { dateCondition, dateFilters } from '../../../services/datedRecords'

/** GET /api/admin/electrical/pond: ecological pond readings. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['electrical'])
  const table = schema.electricalPonds
  const rows = await getDb().select().from(table)
    .where(dateCondition(table.date, await dateFilters(event))).orderBy(asc(table.date))
  return rows.map((row) => ({
    id: String(row.id),
    date: row.date,
    waterLevel: Number(row.waterLevel),
    replenished: row.replenished,
    notes: row.notes,
  }))
})
