import { desc, eq, inArray } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import type { Db } from '../utils/db'
import { isoOrNull } from '../utils/taipeiTime'
import { groupBy } from '../utils/values'
import type { Application } from './applicationForm'
import { usersById } from './applications'
import { filesById, uploadedFilePayload, type UploadedFile } from './attachments'
import { personPayload } from './people'

/** Technical coordination meetings: the current appointment, and the signed minutes of each meeting held. */

export type Meeting = typeof schema.venueOpsMeetings.$inferSelect

/** Newest first. */
export function meetingsOf(applicationId: number, db: Db = getDb()): Promise<Meeting[]> {
  return db.select().from(schema.venueOpsMeetings)
    .where(eq(schema.venueOpsMeetings.applicationId, applicationId))
    .orderBy(desc(schema.venueOpsMeetings.id))
}

export async function meetingsByApplication(ids: readonly number[], db: Db = getDb()): Promise<Map<number, Meeting[]>> {
  if (ids.length === 0) return new Map()
  const rows = await db.select().from(schema.venueOpsMeetings)
    .where(inArray(schema.venueOpsMeetings.applicationId, [...ids]))
    .orderBy(desc(schema.venueOpsMeetings.id))
  return groupBy(rows, (row) => row.applicationId)
}

/** Sorts by when the meeting takes place, latest first. */
export function latestMeetingFirst(a: Meeting, b: Meeting): number {
  return b.meetingTime.getTime() - a.meetingTime.getTime() || b.id - a.id
}

export function meetingPayload(meeting: Meeting, file: UploadedFile | undefined) {
  return {
    id: String(meeting.id),
    meetingAt: isoOrNull(meeting.meetingTime),
    operationsFile: uploadedFilePayload(file),
    createdAt: isoOrNull(meeting.createdAt),
    status: meeting.operationsFileId ? 'completed' : 'awaiting_signature',
  }
}

/** The short form, for the pages that only list the meetings. */
export function meetingSummary(meeting: Meeting, file: UploadedFile | undefined) {
  const { createdAt: _createdAt, operationsFile, ...summary } = meetingPayload(meeting, file)
  if (!operationsFile) return { ...summary, operationsFile: null }
  const { uploadedAt: _uploadedAt, ...fileSummary } = operationsFile
  return { ...summary, operationsFile: fileSummary }
}

/** Which meeting (1, 2, ...) the current appointment is; null without one. */
export function currentMeetingSequence(application: Application, meetings: readonly Meeting[]): number | null {
  if (!application.coordinationMeetingAt) return null
  const latest = meetings.reduce<Meeting | undefined>((last, item) => (!last || item.id > last.id ? item : last), undefined)
  return latest?.meetingTime.getTime() === application.coordinationMeetingAt.getTime()
    ? meetings.length
    : meetings.length + 1
}

/** The appointment and all meeting records of an application. */
export async function coordinationMeetingPayload(application: Application, db: Db = getDb()) {
  const meetings = await meetingsOf(application.id, db)
  const files = await filesById(meetings.map((meeting) => meeting.operationsFileId), db)
  const setters = await usersById([application.coordinationMeetingSetBy], db)
  return {
    sequence: currentMeetingSequence(application, meetings),
    meetingAt: isoOrNull(application.coordinationMeetingAt),
    setAt: isoOrNull(application.coordinationMeetingSetAt),
    setBy: personPayload(setters.get(application.coordinationMeetingSetBy ?? 0)),
    meetings: meetings.map((meeting) => meetingPayload(meeting, files.get(meeting.operationsFileId ?? ''))),
  }
}
