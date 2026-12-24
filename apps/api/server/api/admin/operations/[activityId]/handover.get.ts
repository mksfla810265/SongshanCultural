import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../utils/authorization'
import { scopedCase } from '../../../../services/caseAccess'
import { venueHandoversPayload } from '../../../../services/venueHandovers'

/** GET /api/admin/operations/{id}/handover */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  return venueHandoversPayload(await scopedCase(event))
})
