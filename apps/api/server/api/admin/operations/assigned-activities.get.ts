import { defineEventHandler } from 'h3'
import { and, asc, eq, getTableColumns, gte, lte } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { queryInput } from '../../../utils/input'
import { requireSessionUser } from '../../../utils/session'
import { toDateOnly } from '../../../utils/taipeiTime'
import { validate } from '../../../utils/validation'
import { assignedActivityPayload, loadActivities } from '../../../services/activities'
import { assignedCondition } from '../../../services/activityCalendar'

/** GET /api/admin/operations/assigned-activities?date=: the cases assigned to the signed-in user. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const date = toDateOnly((await validate(queryInput(event), { date: 'nullable|date' })).date)
  const infos = schema.applicationBasicInfos
  const applications = await getDb().select(getTableColumns(schema.applications)).from(schema.applications)
    .leftJoin(infos, eq(infos.applicationId, schema.applications.id))
    .where(and(
      assignedCondition({ department: 'operations', assigneeId: requireSessionUser(event).id }),
      date ? lte(infos.moveInStartDate, date) : undefined,
      date ? gte(infos.moveOutEndDate, date) : undefined,
    ))
    .orderBy(asc(schema.applications.id))
  return (await loadActivities(applications)).map((activity) => assignedActivityPayload(activity, { withSetter: true }))
})
