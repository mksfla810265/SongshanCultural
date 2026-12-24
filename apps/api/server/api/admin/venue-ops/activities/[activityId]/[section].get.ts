import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { scopedCase } from '../../../../../services/caseAccess'
import { readSection } from '../../../../../services/caseSections'

/** GET /api/admin/venue-ops/activities/{id}/{section} */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops', 'operations', 'business'])
  return readSection(await scopedCase(event), getRouterParam(event, 'section'))
})
