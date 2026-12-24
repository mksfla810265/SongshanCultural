import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { requireApplication } from '../../../../../services/applications'
import { venueHandoversPayload } from '../../../../../services/venueHandovers'

/** GET /api/admin/operations/activity-search/{id}/handover */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  return venueHandoversPayload(await requireApplication(getRouterParam(event, 'activityId')))
})
