import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { requireApplication } from '../../../../../services/applications'
import { doorAccessPayload } from '../../../../../services/doorAccess'

/** GET /api/admin/operations/activity-search/{id}/door-access: read-only, also for cases assigned to others. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  return doorAccessPayload(await requireApplication(getRouterParam(event, 'activityId')))
})
