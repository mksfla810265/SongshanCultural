import { defineEventHandler } from 'h3'
import { asc } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { dateCondition, dateFilters } from '../../../services/datedRecords'

/** GET /api/admin/security/handover-schedule?date= */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['security'])
  const table = schema.securityHandoverSchedules
  return getDb().select({ date: table.date, data: table.data }).from(table)
    .where(dateCondition(table.date, await dateFilters(event)))
    .orderBy(asc(table.date))
})
