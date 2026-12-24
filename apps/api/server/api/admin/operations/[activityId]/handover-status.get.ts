import { defineEventHandler } from 'h3'
import { summarizeVenueHandovers } from '#shared/utils/venue-handover'
import { requireEventRoles } from '../../../../utils/authorization'
import { scopedCase } from '../../../../services/caseAccess'
import { venueHandoversPayload } from '../../../../services/venueHandovers'

/** GET /api/admin/operations/{id}/handover-status */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  return summarizeVenueHandovers((await venueHandoversPayload(await scopedCase(event))).venues)
})
