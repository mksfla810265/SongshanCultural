import { defineEventHandler } from 'h3'
import { and, count, eq, gte } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { queryInput } from '../../../utils/input'
import { requireSessionUser } from '../../../utils/session'
import { today, toDateOnly } from '../../../utils/taipeiTime'
import { validate } from '../../../utils/validation'
import { assignedCondition } from '../../../services/activityCalendar'

/** GET /api/admin/operations/assigned-activity-total?startDate=: the user's activities that have not left by that day. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const startDate = toDateOnly((await validate(queryInput(event), { startDate: 'nullable|date' })).startDate) ?? today()
  const infos = schema.applicationBasicInfos
  const [row] = await getDb().select({ total: count() }).from(schema.applications)
    .innerJoin(infos, eq(infos.applicationId, schema.applications.id))
    .where(and(
      assignedCondition({ department: 'operations', assigneeId: requireSessionUser(event).id }),
      gte(infos.moveOutEndDate, startDate),
    ))
  return { total: row!.total }
})
