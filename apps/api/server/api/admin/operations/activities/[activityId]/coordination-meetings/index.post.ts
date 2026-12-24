import { defineEventHandler, getRouterParam, setResponseStatus } from 'h3'
import { requireEventRoles } from '../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../utils/session'
import { validate } from '../../../../../../utils/validation'
import { requireOperationsHandler } from '../../../../../../services/caseAccess'
import { changeCase } from '../../../../../../services/caseWrites'
import { arrangeMeeting, NOT_MEETING_HANDLER } from '../../../../../../services/coordinationMeetingWrites'

/** POST /api/admin/operations/activities/{id}/coordination-meetings: arranges the next meeting. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const user = requireSessionUser(event)
  const meeting = await changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    const { meetingAt } = await validate(input, { meetingAt: 'required|date' })
    await requireOperationsHandler(user, application.id, NOT_MEETING_HANDLER, tx)
    return arrangeMeeting(tx, application, meetingAt, user.id)
  })
  setResponseStatus(event, 201)
  return meeting
})
