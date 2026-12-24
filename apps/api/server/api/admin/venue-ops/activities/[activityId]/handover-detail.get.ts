import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { scopedCase } from '../../../../../services/caseAccess'
import { venueHandoversPayload } from '../../../../../services/venueHandovers'

/** GET /api/admin/venue-ops/activities/{id}/handover-detail */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops', 'operations', 'business'])
  return venueHandoversPayload(await scopedCase(event))
})
