import { defineEventHandler, getRouterParam } from 'h3'
import { requireSessionUser } from '../../../utils/session'
import { requireReadableApplication } from '../../../services/applications'
import { sectionResponse } from '../../../services/applicationSections'

/** GET /api/applications/{id}/{section}: one section, or {} when it was never saved. */
export default defineEventHandler(async (event) => {
  const application = await requireReadableApplication(getRouterParam(event, 'id'), requireSessionUser(event))
  return sectionResponse(application, getRouterParam(event, 'section') ?? '')
})
