import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../utils/authorization'
import { changeScopedCase } from '../../../../services/caseAccess'
import { savePowerEstimate } from '../../../../services/powerRecords'

/** POST /api/admin/venue-ops/{id}/power-estimate */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops'])
  return changeScopedCase(event, savePowerEstimate)
})
