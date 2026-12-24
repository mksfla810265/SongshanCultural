import { defineEventHandler, getRouterParam } from 'h3'
import { getDb } from '@vms/core'
import { requireEventRoles } from '../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../utils/session'
import { requireApplication } from '../../../../../../services/applications'
import { requireOperationsHandler } from '../../../../../../services/caseAccess'
import { meetingsOf } from '../../../../../../services/coordinationMeetings'
import {
  canArrangeMeeting, meetingRecordPayloads, NOT_MEETING_HANDLER,
} from '../../../../../../services/coordinationMeetingWrites'

/** GET /api/admin/operations/activities/{id}/coordination-meetings */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const db = getDb()
  const application = await requireApplication(getRouterParam(event, 'activityId'))
  await requireOperationsHandler(requireSessionUser(event), application.id, NOT_MEETING_HANDLER, db)
  const meetings = await meetingsOf(application.id)
  const canCreate = canArrangeMeeting(meetings)
  return { canCreate, canSetNextMeeting: canCreate, meetings: await meetingRecordPayloads(meetings, db) }
})
