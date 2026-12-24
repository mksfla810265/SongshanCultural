import { defineEventHandler, getRouterParam } from 'h3'
import { getDb } from '@vms/core'
import { requireEventRoles } from '../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../utils/session'
import { requireApplication } from '../../../../../../services/applications'
import { doorAccessPayload, requireDoorAccess } from '../../../../../../services/doorAccess'

/** GET /api/admin/venue-ops/activities/{id}/door-access */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops', 'operations', 'business'])
  const application = await requireApplication(getRouterParam(event, 'activityId'))
  await requireDoorAccess(requireSessionUser(event), application.id, getDb())
  return doorAccessPayload(application)
})
