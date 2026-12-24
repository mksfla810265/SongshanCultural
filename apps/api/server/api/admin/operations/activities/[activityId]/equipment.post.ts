import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { saveSectionOf } from '../../../../../services/caseSections'

/** POST /api/admin/operations/activities/{id}/equipment */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['operations'])
  return saveSectionOf(event, 'equipment')
})
