import { and, asc, eq } from 'drizzle-orm'
import { getDb, loadSignatureImages, schema } from '@vms/core'
import type { Db, SignatureTx, Tx } from '../utils/db'
import { hasAnyRole, type SessionUser } from '../utils/authUser'
import { forbidden, httpError, notFound, validationError } from '../utils/errors'
import { isRecord, toId, type Input } from '../utils/input'
import { addDays, isoOrNull, toDateOnly } from '../utils/taipeiTime'
import { SIGNATURE_RULES, validate } from '../utils/validation'
import { isBlank, list, text } from '../utils/values'
import { canonicalVenueId, normalizeVenueIds, venueName } from '../utils/venueCatalog'
import { venueIdsOf, type Application, type BasicInfo } from './applicationForm'
import { basicInfoOf, usersById } from './applications'
import { worksOnCase } from './caseAccess'
import {
  scheduledDates, SCHEDULED_ENTRY_TIME, SCHEDULED_EXIT_TIME, stageLabel, weekdayLabel, type DoorAccessStage,
} from './doorAccessSchedule'

/** Opening and closing records: per venue and day, when the applicant entered and left, signed by both sides. */

export type DoorAccessEntry = typeof schema.venueOpsDoorAccessEntries.$inferSelect

const table = schema.venueOpsDoorAccessEntries

/** A day without entry has signatures of its own, so changing between the two never reuses a signature. */
const SIGNATURE_COLUMNS = {
  entered: {
    applicant: ['applicantSignature', 'applicantSignedAt'],
    venueAcceptance: ['venueAcceptanceSignature', 'venueAcceptanceSignedAt'],
  },
  notEntered: {
    applicant: ['notEnteredApplicantSignature', 'notEnteredApplicantSignedAt'],
    venueAcceptance: ['notEnteredVenueAcceptanceSignature', 'notEnteredVenueAcceptanceSignedAt'],
  },
} as const

type Signer = keyof (typeof SIGNATURE_COLUMNS)['entered']

/** The signatures that count for the entry as it is now. */
export function entrySignature(entry: DoorAccessEntry, signer: Signer) {
  const [signature, signedAt] = SIGNATURE_COLUMNS[entry.notEntered ? 'notEntered' : 'entered'][signer]
  return { signature: entry[signature], signedAt: entry[signedAt] }
}

function bothSigned(entry: DoorAccessEntry): boolean {
  return !isBlank(entrySignature(entry, 'applicant').signature) && !isBlank(entrySignature(entry, 'venueAcceptance').signature)
}

/** The actual times; the date defaults to the day of the record. Null while not filled in, or when nobody entered. */
export function actualTimes(entry: DoorAccessEntry) {
  const entryTime = entry.notEntered ? null : entry.actualEntryTime || null
  const exitTime = entry.notEntered ? null : entry.actualExitTime || null
  return {
    actualEntryDate: entryTime && (entry.actualEntryDate ?? entry.usageDate),
    actualEntryTime: entryTime,
    actualExitDate: exitTime && (entry.actualExitDate ?? entry.usageDate),
    actualExitTime: exitTime,
  }
}

export async function requireDoorAccess(user: SessionUser, applicationId: number, db: Db) {
  if (hasAnyRole(user, ['business', 'operations_manager'])) return
  if (await worksOnCase(user, applicationId, db)) return
  throw forbidden('目前帳號未被授權存取此活動的門禁資料。')
}

function rowPayload(entry: DoorAccessEntry | undefined, date: string, scheduled: DoorAccessStage[] | undefined) {
  const stages = scheduled ?? ['extra']
  const applicant = entry && entrySignature(entry, 'applicant')
  const venueAcceptance = entry && entrySignature(entry, 'venueAcceptance')
  const times = entry
    ? actualTimes(entry)
    : { actualEntryDate: null, actualEntryTime: null, actualExitDate: null, actualExitTime: null }
  const signed = entry !== undefined && bothSigned(entry)
  return {
    id: entry ? String(entry.id) : null,
    date,
    weekday: weekdayLabel(date),
    stages,
    stageLabel: stageLabel(stages),
    isExtra: scheduled === undefined,
    scheduledEntryTime: SCHEDULED_ENTRY_TIME,
    scheduledExitTime: SCHEDULED_EXIT_TIME,
    ...times,
    notEntered: entry?.notEntered ?? false,
    notEnteredReason: entry?.notEntered ? entry.notEnteredReason : null,
    signatures: { applicant: applicant?.signature ?? '', venueAcceptance: venueAcceptance?.signature ?? '' },
    signatureSaved: { applicant: !isBlank(applicant?.signature), venueAcceptance: !isBlank(venueAcceptance?.signature) },
    signatureSavedAt: { applicant: isoOrNull(applicant?.signedAt), venueAcceptance: isoOrNull(venueAcceptance?.signedAt) },
    bothSigned: signed,
    timeMismatch: signed && times.actualEntryDate !== null && times.actualExitDate !== null
      && (`${times.actualEntryDate} ${times.actualEntryTime}` < `${date} ${SCHEDULED_ENTRY_TIME}`
        || `${times.actualExitDate} ${times.actualExitTime}` > `${date} ${SCHEDULED_EXIT_TIME}`),
    updatedAt: isoOrNull(entry?.updatedAt),
  }
}

async function contactsOf(application: Application, basicInfo: BasicInfo | null, db: Db) {
  const contact = (value: Record<string, unknown>) => ({ name: text(value.name), phone: text(value.phone) })
  const contacts = list(basicInfo?.businessContacts).filter(isRecord).map(contact).filter(({ name, phone }) => name || phone)
  if (contacts.length > 0) return contacts
  if (isRecord(basicInfo?.primaryContact)) return [contact(basicInfo.primaryContact)]
  const applicant = (await usersById([application.applicantId], db)).get(application.applicantId)
  return applicant ? [contact(applicant)] : []
}

/** Every day of every venue: the scheduled ones, whether or not filled in, and the extra ones. */
export async function doorAccessPayload(application: Application, db: Db = getDb()) {
  const basicInfo = await basicInfoOf(application.id, db)
  const entries = await db.select().from(table).where(eq(table.applicationId, application.id)).orderBy(asc(table.usageDate))
  await loadSignatureImages(db, 'door', entries)
  return {
    activity: {
      id: String(application.id),
      activityName: basicInfo?.activityName ?? null,
      organizationName: basicInfo?.organizationName ?? null,
      coordinationMeetingAt: isoOrNull(application.coordinationMeetingAt),
      contacts: await contactsOf(application, basicInfo, db),
    },
    venues: normalizeVenueIds(venueIdsOf(basicInfo)).map((venueId) => {
      const scheduled = scheduledDates(basicInfo, venueId)
      const stored = new Map(entries.filter((entry) => canonicalVenueId(entry.venueId) === venueId)
        .map((entry) => [entry.usageDate, entry]))
      const extra = [...stored.values()].filter((entry) => entry.isExtra && !scheduled.has(entry.usageDate))
      const dates = [...scheduled.keys()]
      return {
        venueId,
        venueName: venueName(venueId) ?? venueId,
        periodStart: dates[0] ?? null,
        periodEnd: dates.at(-1) ?? null,
        rows: [...dates, ...extra.map((entry) => entry.usageDate)].sort()
          .map((date) => rowPayload(stored.get(date), date, scheduled.get(date))),
      }
    }),
  }
}

/** The venue named in the URL, which must be one the application asks for. */
async function requireVenue(tx: Tx, application: Application, value: unknown) {
  const basicInfo = await basicInfoOf(application.id, tx)
  const venueId = canonicalVenueId(value)
  if (!normalizeVenueIds(venueIdsOf(basicInfo)).includes(venueId)) throw notFound()
  return { venueId, scheduled: scheduledDates(basicInfo, venueId) }
}

/** The entry named in the URL, which must belong to the application. */
async function requireEntry(tx: Tx, application: Application, id: unknown): Promise<DoorAccessEntry> {
  const [entry] = await tx.select().from(table).where(eq(table.id, toId(id) ?? 0))
  if (entry?.applicationId !== application.id) throw notFound()
  return entry
}

async function updateEntry(tx: SignatureTx, application: Application, entry: DoorAccessEntry, changes: Partial<DoorAccessEntry>) {
  await tx.signatureFiles.save('door', application.id, changes, entry)
  await tx.update(table).set({ ...changes, updatedAt: new Date() }).where(eq(table.id, entry.id))
  const [updated] = await tx.select().from(table).where(eq(table.id, entry.id))
  const scheduled = scheduledDates(await basicInfoOf(application.id, tx), entry.venueId)
  await loadSignatureImages(tx, 'door', [updated!])
  return rowPayload(updated, entry.usageDate, scheduled.get(entry.usageDate))
}

async function timesInput(input: Input, date: string, entry: DoorAccessEntry): Promise<Partial<DoorAccessEntry>> {
  // Turning "nobody entered" back needs both times; otherwise all may be left empty.
  const time = (others: string) => entry.notEntered
    ? 'required|string|date_format:H:i'
    : `nullable|required_with:${others}|string|date_format:H:i`
  const payload = await validate(input, {
    actualEntryTime: time('actualExitTime,actualEntryDate,actualExitDate'),
    actualExitTime: time('actualEntryTime,actualEntryDate,actualExitDate'),
    actualEntryDate: `nullable|date_format:Y-m-d|after_or_equal:1000-01-01|before_or_equal:${date}`,
    actualExitDate: `nullable|date_format:Y-m-d|after_or_equal:${date}`,
  }, {
    'actualEntryDate.before_or_equal': '實際進場日期必須是開關門紀錄當日或更早',
    'actualExitDate.after_or_equal': '實際退場日期必須是開關門紀錄當日或更晚',
  })

  const entryTime: string | null = payload.actualEntryTime ?? null
  const exitTime: string | null = payload.actualExitTime ?? null
  for (const [field, value] of [['actualEntryTime', entryTime], ['actualExitTime', exitTime]] as const) {
    if (value !== null && Number(value.slice(3)) % 5 !== 0) {
      throw validationError({ [field]: ['分鐘必須以 5 分鐘為單位'] })
    }
  }
  const previous = entry.notEntered ? null : entry
  const entryDate: string | null = entryTime && (payload.actualEntryDate ?? previous?.actualEntryDate ?? date)
  const exitDate: string | null = exitTime && (payload.actualExitDate ?? previous?.actualExitDate ?? date)
  if (entryTime && exitTime && `${entryDate} ${entryTime}` >= `${exitDate} ${exitTime}`) {
    throw validationError({ actualExitTime: ['實際離場時間必須晚於實際進場時間'] })
  }
  return { actualEntryDate: entryDate, actualEntryTime: entryTime, actualExitDate: exitDate, actualExitTime: exitTime }
}

/** Saves a day's times, or that nobody entered. */
export async function saveEntry(
  tx: SignatureTx, application: Application, input: Input, userId: number, params: { venueId: unknown; date: unknown },
) {
  const { venueId, scheduled } = await requireVenue(tx, application, params.venueId)
  const date = String(params.date)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !toDateOnly(date)) throw httpError(422, '日期格式錯誤')
  const payload = await validate(input, { notEntered: 'sometimes|boolean', notEnteredReason: 'nullable|string|max:16000' })
  const notEntered = Boolean(Number(payload.notEntered ?? 0))

  const find = () => tx.select().from(table)
    .where(and(eq(table.applicationId, application.id), eq(table.venueId, venueId), eq(table.usageDate, date)))
  let [entry] = await find()
  if (!entry) {
    if (!scheduled.has(date)) throw httpError(422, '此日期不在原申請期間內，請使用新增額外日期')
    const now = new Date()
    await tx.insert(table).values({
      applicationId: application.id, venueId, usageDate: date, createdBy: userId, createdAt: now, updatedAt: now,
    })
    ;[entry] = await find()
  }
  if (bothSigned(entry!)) throw httpError(409, '此紀錄已完成雙方簽名，請先重置紀錄再重新登錄')

  return updateEntry(tx, application, entry!, {
    notEntered,
    notEnteredReason: notEntered ? payload.notEnteredReason ?? null : null,
    createdBy: entry!.createdBy ?? userId,
    updatedBy: userId,
    ...(notEntered ? {} : await timesInput(input, date, entry!)),
  })
}

/** Adds the day before the first or after the last one. */
export async function addExtraEntry(tx: Tx, application: Application, input: Input, userId: number, venue: unknown) {
  const { venueId, scheduled } = await requireVenue(tx, application, venue)
  const { date } = await validate(input, { date: 'required|date_format:Y-m-d' })
  if (scheduled.size === 0) throw httpError(422, '此場地沒有可供比對的原申請日期')

  const extra = await tx.select({ date: table.usageDate }).from(table)
    .where(and(eq(table.applicationId, application.id), eq(table.venueId, venueId), eq(table.isExtra, true)))
  const dates = [...scheduled.keys(), ...extra.map((row) => row.date)].sort()
  if (dates.includes(date)) throw httpError(422, '此日期已經存在')
  const [before, after] = [addDays(dates[0]!, -1), addDays(dates.at(-1)!, 1)]
  if (date !== before && date !== after) {
    throw httpError(422, `額外日期必須與目前活動日期連續，只能新增 ${before} 或 ${after}`)
  }

  const now = new Date()
  const [result] = await tx.insert(table).values({
    applicationId: application.id, venueId, usageDate: date, isExtra: true,
    createdBy: userId, updatedBy: userId, createdAt: now, updatedAt: now,
  })
  return rowPayload(await requireEntry(tx, application, result.insertId), date, undefined)
}

export async function signEntry(tx: SignatureTx, application: Application, input: Input, userId: number, id: unknown) {
  const entry = await requireEntry(tx, application, id)
  const payload = await validate(input, {
    key: 'required|in:applicant,venueAcceptance',
    signature: ['required', ...SIGNATURE_RULES],
    notEntered: 'sometimes|boolean',
  })
  if (payload.notEntered != null && Boolean(Number(payload.notEntered)) !== entry.notEntered) {
    throw httpError(409, '進場狀態已更新，請重新載入紀錄後再簽名')
  }
  if (!entry.notEntered && (!entry.actualEntryTime || !entry.actualExitTime)) {
    throw httpError(422, '請先儲存實際進場與離場時間')
  }
  const signer = payload.key as Signer
  if (!isBlank(entrySignature(entry, signer).signature)) throw httpError(409, '此簽名已儲存，不可覆寫')
  const [signature, signedAt] = SIGNATURE_COLUMNS[entry.notEntered ? 'notEntered' : 'entered'][signer]
  return updateEntry(tx, application, entry, { [signature]: payload.signature, [signedAt]: new Date(), updatedBy: userId })
}

/** Clears a finished record so it can be filled in and signed again. */
export async function resetEntry(tx: SignatureTx, application: Application, userId: number, id: unknown) {
  const entry = await requireEntry(tx, application, id)
  if (!bothSigned(entry)) throw httpError(409, '只有已完成雙方簽名的紀錄可以重置')
  const signatures = Object.values(SIGNATURE_COLUMNS).flatMap((signers) => Object.values(signers).flat())
  return updateEntry(tx, application, entry, {
    actualEntryDate: null,
    actualEntryTime: null,
    actualExitDate: null,
    actualExitTime: null,
    notEntered: false,
    notEnteredReason: null,
    ...Object.fromEntries(signatures.map((column) => [column, null])),
    updatedBy: userId,
  })
}

export async function deleteExtraEntry(tx: SignatureTx, application: Application, id: unknown) {
  const entry = await requireEntry(tx, application, id)
  const scheduled = scheduledDates(await basicInfoOf(application.id, tx), entry.venueId)
  if (!entry.isExtra || scheduled.has(entry.usageDate)) throw httpError(422, '原申請日期不可刪除')
  await tx.signatureFiles.remove('door', entry)
  await tx.delete(table).where(eq(table.id, entry.id))
}
