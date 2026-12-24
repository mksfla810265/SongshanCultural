import type { H3Event } from 'h3'
import { and, asc, eq, gte, inArray, lte, sql } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireSessionUser } from '../utils/session'
import { today, toDateOnly } from '../utils/taipeiTime'
import { queryInput } from '../utils/input'
import { isUnset, list, text } from '../utils/values'
import { venueName } from '../utils/venueCatalog'
import { validate } from '../utils/validation'
import { assignedCondition } from './activityCalendar'
import { venueIdsOf } from './applicationForm'
import { rowsByApplication } from './applications'
import { filesById } from './attachments'
import { latestMeetingFirst, meetingsByApplication, meetingSummary } from './coordinationMeetings'

/**
 * Activities on site on a day (or during a range), with their contacts and
 * responsible people. Used by security and by the electrical department.
 */
export async function activityPersonnel(event: H3Event) {
  const user = requireSessionUser(event)
  const input = queryInput(event)
  await validate(input, { date: 'nullable|date', startDate: 'nullable|date', endDate: 'nullable|date' })
  const date = toDateOnly(input.date) ?? today()
  const startDate = toDateOnly(input.startDate)
  const endDate = toDateOnly(input.endDate)
  const [from, to] = startDate && endDate ? [startDate, endDate] : [date, date]
  const venueId = text(input.venueId)

  const db = getDb()
  const infos = schema.applicationBasicInfos
  const rows = await db.select({ application: schema.applications, basicInfo: infos }).from(schema.applications)
    .innerJoin(infos, eq(infos.applicationId, schema.applications.id))
    .where(and(
      inArray(schema.applications.status, ['submitted', 'reviewing', 'approved', 'closed']),
      lte(infos.moveInStartDate, to),
      gte(infos.moveOutEndDate, from),
      venueId ? sql`JSON_CONTAINS(${infos.venueIds}, ${JSON.stringify(venueId)})` : undefined,
      user.roles.includes('admin') ? undefined : assignedCondition({ department: 'operations' }),
    ))
    .orderBy(asc(schema.applications.id))

  const ids = rows.map(({ application }) => application.id)
  const personnel = await rowsByApplication(schema.applicationPersonnels, ids)
  const meetingsById = await meetingsByApplication(ids)
  for (const meetings of meetingsById.values()) meetings.sort(latestMeetingFirst)
  const files = await filesById([...meetingsById.values()].flat().map((meeting) => meeting.operationsFileId))

  return rows.map(({ application, basicInfo }) => {
    const venueIds = venueIdsOf(basicInfo)
    const venueNames = venueIds.map((id) => venueName(id) ?? id)
    const phoneList = list(basicInfo.phoneList)
    return {
      id: String(application.id),
      activityName: basicInfo.activityName,
      organizationName: basicInfo.organizationName,
      venueIds,
      venueNames,
      venueName: venueNames.join('、'),
      moveInStartDate: basicInfo.moveInStartDate,
      moveInEndDate: basicInfo.moveInEndDate,
      activityStartDate: basicInfo.activityStartDate,
      activityEndDate: basicInfo.activityEndDate,
      moveOutStartDate: basicInfo.moveOutStartDate,
      moveOutEndDate: basicInfo.moveOutEndDate,
      activityDescription: basicInfo.activityDescription,
      activityType: basicInfo.activityType,
      admissionType: basicInfo.admissionType,
      primaryContact: basicInfo.primaryContact,
      secondaryContact: basicInfo.secondaryContact,
      phoneList,
      contactPersonnel: [basicInfo.primaryContact, basicInfo.secondaryContact, ...phoneList]
        .filter((contact) => contact !== null && typeof contact === 'object' && Object.values(contact).some((value) => !isUnset(value))),
      personnel: list(personnel.get(application.id)?.personnel),
      coordinationMeetings: (meetingsById.get(application.id) ?? [])
        .map((meeting) => meetingSummary(meeting, files.get(meeting.operationsFileId ?? ''))),
    }
  })
}
