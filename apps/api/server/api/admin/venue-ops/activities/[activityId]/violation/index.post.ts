import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../../../utils/authorization'
import { saveSectionOf } from '../../../../../../services/caseSections'

/** POST /api/admin/venue-ops/activities/{id}/violation */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops'])
  return saveSectionOf(event, 'violation')
})
