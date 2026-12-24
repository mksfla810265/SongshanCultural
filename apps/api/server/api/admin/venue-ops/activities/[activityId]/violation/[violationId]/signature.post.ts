import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../../utils/session'
import { changeScopedCase } from '../../../../../../../services/caseAccess'
import { signViolation } from '../../../../../../../services/violations'

/** POST /api/admin/venue-ops/activities/{id}/violation/{violationId}/signature. Operations cannot sign. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops'])
  return changeScopedCase(event, (tx, application, input) =>
    signViolation(tx, application, input, getRouterParam(event, 'violationId'), requireSessionUser(event)))
})
