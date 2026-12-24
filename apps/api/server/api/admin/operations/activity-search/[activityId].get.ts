import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../utils/authorization'
import { loadActivities, venueActivityDetailPayload } from '../../../../services/activities'
import { requireApplication } from '../../../../services/applications'

/** GET /api/admin/operations/activity-search/{id} */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const [activity] = await loadActivities([await requireApplication(getRouterParam(event, 'activityId'))])
  return venueActivityDetailPayload(activity!)
})
