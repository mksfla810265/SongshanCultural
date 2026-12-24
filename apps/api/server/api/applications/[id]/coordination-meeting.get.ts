import { defineEventHandler, getRouterParam } from 'h3'
import { requireSessionUser } from '../../../utils/session'
import { requireReadableApplication } from '../../../services/applications'
import { coordinationMeetingPayload } from '../../../services/coordinationMeetings'

/** GET /api/applications/{id}/coordination-meeting: the appointment and the meeting records. */
export default defineEventHandler(async (event) =>
  coordinationMeetingPayload(await requireReadableApplication(getRouterParam(event, 'id'), requireSessionUser(event))))
