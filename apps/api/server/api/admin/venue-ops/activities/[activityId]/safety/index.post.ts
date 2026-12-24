import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../../../utils/authorization'
import { saveSectionOf } from '../../../../../../services/caseSections'

/** POST /api/admin/venue-ops/activities/{id}/safety */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops'])
  return saveSectionOf(event, 'safety')
})
