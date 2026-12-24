import { defineEventHandler } from 'h3'
import { asc } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { dateCondition, dateFilters } from '../../../services/datedRecords'

/** GET /api/admin/venue-ops/schedule?startDate=&endDate=: the duty roster per day. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops'])
  const { startDate, endDate } = await dateFilters(event)
  const table = schema.venueOpsSchedules
  return getDb().select({ date: table.date, data: table.data }).from(table)
    .where(dateCondition(table.date, { date: null, startDate, endDate }))
    .orderBy(asc(table.date))
})
