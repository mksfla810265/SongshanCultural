import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../../../utils/authorization'
import { changeScopedCase } from '../../../../../../../services/caseAccess'
import { updateViolation } from '../../../../../../../services/violations'

/** PUT /api/admin/venue-ops/activities/{id}/violation/{violationId} */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops'])
  return changeScopedCase(event, (tx, application, input) =>
    updateViolation(tx, application, input, getRouterParam(event, 'violationId')))
})
