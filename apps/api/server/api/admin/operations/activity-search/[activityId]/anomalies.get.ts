import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../utils/session'
import { anomaliesPayload } from '../../../../../services/anomalies'
import { requireApplication } from '../../../../../services/applications'

/** GET /api/admin/operations/activity-search/{id}/anomalies */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  return anomaliesPayload(await requireApplication(getRouterParam(event, 'activityId')), requireSessionUser(event))
})
