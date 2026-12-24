import { defineEventHandler } from 'h3'
import { and, eq, gte, lte } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { queryInput } from '../../../utils/input'
import { requireSessionUser } from '../../../utils/session'
import { addDays, eachDate, today, toDateOnly } from '../../../utils/taipeiTime'
import { validationError } from '../../../utils/errors'
import { validate } from '../../../utils/validation'
import { assignedCondition } from '../../../services/activityCalendar'

const MAX_DAYS = 366

/** GET /api/admin/operations/assigned-activity-counts?startDate=&endDate=: the user's activities on site per day. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const input = await validate(queryInput(event), { startDate: 'nullable|date', endDate: 'nullable|date' })
  const startDate = toDateOnly(input.startDate) ?? addDays(today(), -3)
  const endDate = toDateOnly(input.endDate) ?? addDays(today(), 3)
  if (addDays(startDate, MAX_DAYS - 1) < endDate) {
    throw validationError({ endDate: [`查詢日期範圍最多為 ${MAX_DAYS} 天。`] })
  }

  const infos = schema.applicationBasicInfos
  const stays = await getDb().select({ start: infos.moveInStartDate, end: infos.moveOutEndDate }).from(schema.applications)
    .innerJoin(infos, eq(infos.applicationId, schema.applications.id))
    .where(and(
      assignedCondition({ department: 'operations', assigneeId: requireSessionUser(event).id }),
      lte(infos.moveInStartDate, endDate),
      gte(infos.moveOutEndDate, startDate),
    ))
  return Object.fromEntries(eachDate(startDate, endDate)
    .map((date) => [date, stays.filter(({ start, end }) => start! <= date && date <= end!).length]))
})
