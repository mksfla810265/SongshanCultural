import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../../utils/authorization'
import { notFound } from '../../../../../../utils/errors'
import { sectionResponse } from '../../../../../../services/applicationSections'
import { requireApplication } from '../../../../../../services/applications'

/** GET /api/admin/operations/activity-search/{id}/application-sections/{personnel|electricity} */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const section = getRouterParam(event, 'section')
  if (section !== 'personnel' && section !== 'electricity') throw notFound()
  return sectionResponse(await requireApplication(getRouterParam(event, 'activityId')), section)
})
