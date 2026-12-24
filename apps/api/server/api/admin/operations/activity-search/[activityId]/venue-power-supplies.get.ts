import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { requireApplication } from '../../../../../services/applications'
import { venuePowerSuppliesPayload } from '../../../../../services/powerSupplies'

/** GET /api/admin/operations/activity-search/{id}/venue-power-supplies */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  return venuePowerSuppliesPayload(await requireApplication(getRouterParam(event, 'activityId')))
})
