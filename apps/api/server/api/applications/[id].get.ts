import { defineEventHandler, getRouterParam } from 'h3'
import { requireSessionUser } from '../../utils/session'
import { requireReadableApplication } from '../../services/applications'
import { applicationPayload } from '../../services/applicationSections'

/** GET /api/applications/{id}: the application with all its sections. */
export default defineEventHandler(async (event) =>
  applicationPayload(await requireReadableApplication(getRouterParam(event, 'id'), requireSessionUser(event))))
