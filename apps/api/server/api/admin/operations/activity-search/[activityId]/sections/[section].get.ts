import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../../utils/authorization'
import { requireApplication } from '../../../../../../services/applications'
import { readSection } from '../../../../../../services/caseSections'

/** GET /api/admin/operations/activity-search/{id}/sections/{section} */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  return readSection(await requireApplication(getRouterParam(event, 'activityId')), getRouterParam(event, 'section'))
})
