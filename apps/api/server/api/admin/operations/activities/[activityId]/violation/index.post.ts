import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../../../utils/authorization'
import { saveSectionOf } from '../../../../../../services/caseSections'

/** POST /api/admin/operations/activities/{id}/violation */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['operations'])
  return saveSectionOf(event, 'violation')
})
