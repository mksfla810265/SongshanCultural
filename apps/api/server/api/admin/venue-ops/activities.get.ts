import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../utils/authorization'
import { queryInput } from '../../../utils/input'
import { requireSessionUser } from '../../../utils/session'
import { caseScope } from '../../../services/caseAccess'
import { venueActivities } from '../../../services/venueActivities'

/** GET /api/admin/venue-ops/activities?date=|startDate=&endDate=&venueId=&scheduleScope=daily */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops', 'operations', 'business'])
  return venueActivities(queryInput(event), caseScope(requireSessionUser(event)))
})
