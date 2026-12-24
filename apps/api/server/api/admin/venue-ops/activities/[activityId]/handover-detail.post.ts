import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { changeScopedCase } from '../../../../../services/caseAccess'
import { saveHandovers, venueHandoversPayload } from '../../../../../services/venueHandovers'

/** POST /api/admin/venue-ops/activities/{id}/handover-detail: saves the venues sent in `venues`. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops'])
  return changeScopedCase(event, async (tx, application, { venues }) => {
    await saveHandovers(tx, application, venues)
    return venueHandoversPayload(application, tx)
  })
})
