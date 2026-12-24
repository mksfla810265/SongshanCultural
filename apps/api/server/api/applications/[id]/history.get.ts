import { defineEventHandler, getRouterParam } from 'h3'
import { requireSessionUser } from '../../../utils/session'
import { requireReadableApplication } from '../../../services/applications'
import { historyPayload } from '../../../services/workflow'

/** GET /api/applications/{id}/history: the review timeline. */
export default defineEventHandler(async (event) =>
  historyPayload(await requireReadableApplication(getRouterParam(event, 'id'), requireSessionUser(event))))
