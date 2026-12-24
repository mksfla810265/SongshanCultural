import { defineEventHandler, getRouterParam } from 'h3'
import { getDb } from '@vms/core'
import { ALL_DEPARTMENTS, requireEventRoles } from '../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../utils/session'
import { anomaliesPayload, requireAnomalyAccess } from '../../../../../services/anomalies'
import { requireApplication } from '../../../../../services/applications'

/** GET /api/admin/activities/{id}/anomalies */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ALL_DEPARTMENTS)
  const user = requireSessionUser(event)
  const application = await requireApplication(getRouterParam(event, 'activityId'))
  await requireAnomalyAccess(user, application.id, getDb(), { reading: true })
  return anomaliesPayload(application, user)
})
