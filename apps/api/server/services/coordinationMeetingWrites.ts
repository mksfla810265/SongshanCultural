import { eq } from 'drizzle-orm'
import { schema } from '@vms/core'
import type { Db, Tx } from '../utils/db'
import { forbidden, notFound, validationError } from '../utils/errors'
import { toId } from '../utils/input'
import { minuteOf, parseTaipei } from '../utils/taipeiTime'
import type { Application } from './applicationForm'
import { usersById } from './applications'
import { filesById } from './attachments'
import { updateApplication } from './caseWrites'
import { meetingPayload, meetingsOf, type Meeting } from './coordinationMeetings'

/** Operations arranging technical coordination meetings and filing the signed minutes. */

export const NOT_MEETING_HANDLER = '僅限此活動的維運負責人員操作技術會議紀錄。'

/** A new meeting may only be arranged once the minutes of the last one are in. `meetings`: newest first. */
export function canArrangeMeeting(meetings: readonly Meeting[]): boolean {
  return meetings.length === 0 || Boolean(meetings[0]!.operationsFileId)
}

export async function meetingRecordPayloads(meetings: readonly Meeting[], db: Db) {
  const files = await filesById(meetings.map((meeting) => meeting.operationsFileId), db)
  const users = await usersById(meetings.map((meeting) => meeting.createdBy), db)
  return meetings.map((meeting) => {
    const creator = users.get(meeting.createdBy ?? 0)
    return {
      ...meetingPayload(meeting, files.get(meeting.operationsFileId ?? '')),
      createdBy: creator ? { id: String(creator.id), name: creator.name } : null,
    }
  })
}

async function meetingRecordPayload(id: number, tx: Tx) {
  const rows = await tx.select().from(schema.venueOpsMeetings).where(eq(schema.venueOpsMeetings.id, id))
  return (await meetingRecordPayloads(rows, tx))[0]!
}

function meetingTime(value: unknown): Date {
  const time = parseTaipei(value)!
  if (minuteOf(time) % 10 !== 0 || time.getUTCSeconds() !== 0) {
    throw validationError({ meetingAt: ['技術會議時間需以 10 分鐘為單位。'] })
  }
  return time
}

/** Records the time as the current appointment of the application. */
async function setAppointment(tx: Tx, application: Application, time: Date, userId: number) {
  await updateApplication(tx, application, {
    coordinationMeetingAt: time,
    coordinationMeetingSetBy: userId,
    coordinationMeetingSetAt: new Date(),
  })
}

export async function arrangeMeeting(tx: Tx, application: Application, meetingAt: unknown, userId: number) {
  const time = meetingTime(meetingAt)
  const meetings = await meetingsOf(application.id, tx)
  if (!canArrangeMeeting(meetings)) {
    throw validationError({ meeting: ['請先上傳最新一筆已簽署技術會議紀錄，才能新增下一次會議。'] })
  }
  if (meetings[0] && time <= meetings[0].meetingTime) {
    throw validationError({ meetingAt: ['新的技術會議時間必須晚於前一次會議時間。'] })
  }

  const now = new Date()
  const [result] = await tx.insert(schema.venueOpsMeetings).values({
    applicationId: application.id, meetingTime: time, createdBy: userId, createdAt: now, updatedAt: now,
  })
  await setAppointment(tx, application, time, userId)
  return meetingRecordPayload(result.insertId, tx)
}

async function requireMeeting(tx: Tx, application: Application, id: unknown) {
  // Newest first, so the next meeting comes before this one in the list.
  const meetings = await meetingsOf(application.id, tx)
  const index = meetings.findIndex((row) => row.id === toId(id))
  const meeting = meetings[index]
  if (!meeting) throw notFound()
  return { meeting, next: meetings[index - 1], previous: meetings[index + 1] }
}

export async function moveMeeting(tx: Tx, application: Application, id: unknown, meetingAt: unknown, userId: number) {
  const time = meetingTime(meetingAt)
  const { meeting, next, previous } = await requireMeeting(tx, application, id)
  if (meeting.operationsFileId) {
    throw validationError({ meetingAt: ['已上傳技術會議紀錄，無法再修改會議時間。'] })
  }
  if (previous && time <= previous.meetingTime) {
    throw validationError({ meetingAt: ['技術會議時間必須晚於前一次會議時間。'] })
  }
  if (next && time >= next.meetingTime) {
    throw validationError({ meetingAt: ['技術會議時間必須早於下一次會議時間。'] })
  }

  await tx.update(schema.venueOpsMeetings).set({ meetingTime: time, updatedAt: new Date() })
    .where(eq(schema.venueOpsMeetings.id, meeting.id))
  if (!next) await setAppointment(tx, application, time, userId)
  return meetingRecordPayload(meeting.id, tx)
}

/** Files the signed minutes: a PDF the same person uploaded. */
export async function fileMinutes(tx: Tx, application: Application, id: unknown, fileId: string, userId: number) {
  const file = (await filesById([fileId], tx)).get(fileId)!
  if (file.uploadedBy !== userId) {
    throw forbidden('只能使用目前帳號上傳的已簽署技術會議紀錄。')
  }
  if (file.mimeType !== 'application/pdf') {
    throw validationError({ fileId: ['已簽署技術會議紀錄必須是 PDF 檔案。'] })
  }
  const { meeting } = await requireMeeting(tx, application, id)
  await tx.update(schema.venueOpsMeetings).set({ operationsFileId: file.id, updatedAt: new Date() })
    .where(eq(schema.venueOpsMeetings.id, meeting.id))
  return meetingRecordPayload(meeting.id, tx)
}
