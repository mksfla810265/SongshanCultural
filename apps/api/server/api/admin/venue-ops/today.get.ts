import { defineEventHandler } from 'h3'
import { gte, lte, ne } from 'drizzle-orm'
import { schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { requireSessionUser } from '../../../utils/session'
import { today } from '../../../utils/taipeiTime'
import { caseScope } from '../../../services/caseAccess'
import { activitiesWhere } from '../../../services/venueActivities'

/** GET /api/admin/venue-ops/today: the activities open today. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops'])
  return activitiesWhere([
    caseScope(requireSessionUser(event)),
    ne(schema.applications.status, 'closed'),
    lte(schema.applicationBasicInfos.activityStartDate, today()),
    gte(schema.applicationBasicInfos.activityEndDate, today()),
  ])
})
