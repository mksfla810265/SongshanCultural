import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { saveSectionOf } from '../../../../../services/caseSections'

/** POST /api/admin/venue-ops/activities/{id}/{section} */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops'])
  return saveSectionOf(event, getRouterParam(event, 'section'))
})
