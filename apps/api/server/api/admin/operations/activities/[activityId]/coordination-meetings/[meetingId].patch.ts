import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../../utils/authorization'
import { validationError } from '../../../../../../utils/errors'
import { requireSessionUser } from '../../../../../../utils/session'
import { validate } from '../../../../../../utils/validation'
import { uploadedFile } from '../../../../../../services/attachments'
import { requireOperationsHandler } from '../../../../../../services/caseAccess'
import { changeCase } from '../../../../../../services/caseWrites'
import { fileMinutes, moveMeeting, NOT_MEETING_HANDLER } from '../../../../../../services/coordinationMeetingWrites'

/** PATCH /api/admin/operations/activities/{id}/coordination-meetings/{meetingId}: moves the meeting, or files its signed minutes. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['operations'])
  const user = requireSessionUser(event)
  const meetingId = getRouterParam(event, 'meetingId')
  return changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    const payload = await validate(input, {
      fileId: ['required_without:meetingAt', 'string', uploadedFile(tx)],
      meetingAt: 'required_without:fileId|date',
    })
    if ('fileId' in payload && 'meetingAt' in payload) {
      throw validationError({ meeting: ['一次只能修改會議時間或上傳技術會議紀錄。'] })
    }
    await requireOperationsHandler(user, application.id, NOT_MEETING_HANDLER, tx)
    return 'meetingAt' in payload
      ? moveMeeting(tx, application, meetingId, payload.meetingAt, user.id)
      : fileMinutes(tx, application, meetingId, payload.fileId, user.id)
  })
})
