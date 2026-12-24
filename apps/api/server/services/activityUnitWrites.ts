import { randomInt } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { schema } from '@vms/core'
import { isParkClosureDate } from '#shared/utils/park-closure'
import type { Db, Tx } from '../utils/db'
import { httpError } from '../utils/errors'
import type { Input } from '../utils/input'
import { toDateOnly } from '../utils/taipeiTime'
import { validate } from '../utils/validation'
import { list } from '../utils/values'
import { canonicalVenueId, normalizeVenueIds } from '../utils/venueCatalog'
import { SECTION_KEYS, SECTION_TABLES, type Application } from './applicationForm'
import { basicInfoOf, usersById } from './applications'
import { filesById } from './attachments'
import { updateApplication } from './caseWrites'
import { findConflict, rangesOverlap, STAGES, storedPeriods, type DateRange, type Stage } from './venueBookings'

/** Business registering an activity unit: the applicant's account, the application, and the venues it takes. */

const STAGE_LABELS: Record<Stage, string> = { moveIn: '進場', activity: '活動', moveOut: '撤場' }

const ATTACHMENT_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png'])

type VenuePeriod = Record<Stage, DateRange> & { venueId: string; venueName: string; other: string }

const invalid = (message: string) => httpError(422, message)

/** Checks the form as far as that needs no other application. */
export async function activityUnitInput(input: Input) {
  const payload = await validate(input, {
    activityName: 'required|string|max:255',
    'applicationDates.other': 'nullable|string',
    venueApplicationDates: 'required|array|min:1',
    'venueApplicationDates.*.venueId': 'required|string',
    'venueApplicationDates.*.venueName': 'nullable|string',
    ...Object.fromEntries(STAGES.flatMap((stage) => [
      [`venueApplicationDates.*.${stage}`, 'required|array'],
      [`venueApplicationDates.*.${stage}.start`, 'required|date'],
      [`venueApplicationDates.*.${stage}.end`, 'required|date'],
    ])),
    'venueApplicationDates.*.other': 'nullable|string',
    organizationName: 'required|string|max:255',
    businessNumber: 'required|string|regex:/^\\d{8}$/',
    businessContacts: 'required|array|min:1',
    'businessContacts.*.name': 'required|string',
    'businessContacts.*.phone': 'required|string',
    // Also the phone number of the applicant's account.
    'businessContacts.0.phone': 'max:20',
    responsiblePerson: 'required|string|max:255',
    activityFormat: 'required|string',
    venueIds: 'required|array|min:1',
    'venueIds.*': 'required|string',
    attachmentFileIds: 'nullable|array',
    'attachmentFileIds.*': 'required|string',
  })
  const range = (value: Record<string, unknown>): DateRange => ({ start: toDateOnly(value.start)!, end: toDateOnly(value.end)! })
  const periods = Object.values(payload.venueApplicationDates as Record<string, any>[]).map((period): VenuePeriod => ({
    venueId: canonicalVenueId(period.venueId),
    venueName: period.venueName ?? '',
    moveIn: range(period.moveIn),
    activity: range(period.activity),
    moveOut: range(period.moveOut),
    other: period.other ?? '',
  }))
  return {
    applicantName: payload.responsiblePerson as string,
    applicantPhone: payload.businessContacts[0].phone as string,
    activityName: payload.activityName as string,
    organizationName: payload.organizationName as string,
    businessNumber: payload.businessNumber as string,
    businessContacts: payload.businessContacts as Record<string, string>[],
    activityFormat: payload.activityFormat as string,
    venueIds: normalizeVenueIds(payload.venueIds),
    attachmentFileIds: list<string>(payload.attachmentFileIds),
    periods,
  }
}

export type ActivityUnitInput = Awaited<ReturnType<typeof activityUnitInput>>

/** The dates make sense on their own. A start or end on a park closure day may only stay where it already was. */
function checkPeriods(periods: readonly VenuePeriod[], existing: readonly Record<string, any>[]) {
  for (const period of periods) {
    const name = period.venueName || period.venueId
    for (const stage of STAGES) {
      const { start, end } = period[stage]
      if (start > end) throw invalid(`${name}的${STAGE_LABELS[stage]}訖日不得早於起日`)
      if (!isParkClosureDate(start) && !isParkClosureDate(end)) continue
      const unchanged = existing.some((other) => canonicalVenueId(other.venueId) === period.venueId
        && toDateOnly(other[stage]?.start) === start && toDateOnly(other[stage]?.end) === end)
      if (!unchanged) throw invalid(`${name}的${STAGE_LABELS[stage]}日期起訖不可選擇除夕，當日園區休園`)
    }
    if (period.activity.start < period.moveIn.end) throw invalid(`${name}的活動開始時間不得早於進場結束時間`)
    if (period.moveOut.start < period.activity.end) throw invalid(`${name}的撤場開始時間不得早於活動結束時間`)
  }

  periods.forEach((period, index) => {
    const clashes = periods.slice(0, index).some((other) => other.venueId === period.venueId
      && STAGES.some((stage) => STAGES.some((otherStage) => rangesOverlap(period[stage], other[otherStage]))))
    if (clashes) throw invalid(`${period.venueName || period.venueId}不同時段不可重疊`)
  })
}

async function checkAttachments(ids: readonly string[], db: Db) {
  const files = await filesById(ids, db)
  for (const id of ids) {
    const file = files.get(id)
    if (!file) throw invalid('附件檔案不存在')
    if (!ATTACHMENT_TYPES.has(file.mimeType)) throw invalid('附件僅限 PDF、JPG、PNG 格式')
  }
}

/** 422 when the dates are wrong or a venue is already taken. `application` is the one being changed, if any. */
export async function checkActivityUnit(input: ActivityUnitInput, application: Application | null, db: Db) {
  const basicInfo = application && await basicInfoOf(application.id, db)
  const existing = storedPeriods(basicInfo)
  checkPeriods(input.periods, existing)

  const datedVenues = new Set(input.periods.map((period) => period.venueId))
  if (datedVenues.size !== input.venueIds.length || input.venueIds.some((id) => !datedVenues.has(id))) {
    throw invalid('申請時間需與租用場地範圍一致')
  }
  const wanted = input.periods.flatMap((period) => STAGES.map((stage) => ({ venueId: period.venueId, ...period[stage] })))
  if (await findConflict(wanted, { exceptApplicationId: application?.id ?? null }, db)) {
    throw invalid('所選擇時間該場地已有安排')
  }
  await checkAttachments(input.attachmentFileIds, db)
}

/** Everything business fills in counts as done; the applicant completes the rest. */
const completionStatus = () => Object.fromEntries(SECTION_KEYS.map((key) => [key, true]))

async function saveBasicInfo(tx: Tx, application: Application, input: ActivityUnitInput) {
  const now = new Date()
  for (const key of SECTION_KEYS) {
    await tx.insert(SECTION_TABLES[key])
      .values({ applicationId: application.id, createdAt: now, updatedAt: now })
      .onDuplicateKeyUpdate({ set: { applicationId: application.id } })
  }

  const overall = (stage: Stage): DateRange => ({
    start: input.periods.map((period) => period[stage].start).sort()[0]!,
    end: input.periods.map((period) => period[stage].end).sort().at(-1)!,
  })
  const others = input.periods.filter((period) => period.other)
    .map((period) => `${period.venueName || period.venueId}: ${period.other}`)
  await tx.update(schema.applicationBasicInfos).set({
    organizationName: input.organizationName,
    unifiedBusinessNumber: input.businessNumber,
    activityName: input.activityName,
    activityDescription: input.activityFormat,
    venueIds: input.venueIds,
    venueApplicationDates: input.periods,
    moveInStartDate: overall('moveIn').start,
    moveInEndDate: overall('moveIn').end,
    activityStartDate: overall('activity').start,
    activityEndDate: overall('activity').end,
    moveOutStartDate: overall('moveOut').start,
    moveOutEndDate: overall('moveOut').end,
    elseDate: others.length > 0 ? others.join('；') : null,
    businessContacts: input.businessContacts,
    businessAttachmentFileIds: input.attachmentFileIds,
    updatedAt: now,
  }).where(eq(schema.applicationBasicInfos.applicationId, application.id))
}

const ACCOUNT_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

async function newAccountName(tx: Tx): Promise<string> {
  for (;;) {
    const account = Array.from({ length: 8 }, () => ACCOUNT_ALPHABET[randomInt(ACCOUNT_ALPHABET.length)]).join('')
    const [taken] = await tx.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.account, account))
    if (!taken) return account
  }
}

/** Creates the applicant's account (nobody knows its password until operations sets one) and the application. */
export async function createActivityUnit(tx: Tx, input: ActivityUnitInput, passwordHash: string, creatorId: number) {
  const now = new Date()
  const [user] = await tx.insert(schema.users).values({
    name: input.applicantName,
    account: await newAccountName(tx),
    password: passwordHash,
    phone: input.applicantPhone,
    role: 'applicant',
    createdAt: now,
    updatedAt: now,
  })
  const [result] = await tx.insert(schema.applications).values({
    applicantId: user.insertId,
    createdBy: creatorId,
    status: 'draft',
    completionStatus: completionStatus(),
    businessVerifiedAt: now,
    createdAt: now,
    updatedAt: now,
  })
  const [application] = await tx.select().from(schema.applications).where(eq(schema.applications.id, result.insertId))
  await saveBasicInfo(tx, application!, input)
  return application!
}

export async function updateActivityUnit(tx: Tx, application: Application, input: ActivityUnitInput) {
  const applicant = (await usersById([application.applicantId], tx)).get(application.applicantId)
  if (applicant?.role !== 'applicant') throw invalid('該申請案沒有對應的申請者帳號')

  await tx.update(schema.users)
    .set({ name: input.applicantName, phone: input.applicantPhone, isActive: true, updatedAt: new Date() })
    .where(eq(schema.users.id, applicant.id))
  const updated = await updateApplication(tx, application, {
    status: !application.submittedAt ? 'draft' : application.status === 'approved' ? 'approved' : 'reviewing',
    completionStatus: completionStatus(),
    businessVerifiedAt: application.businessVerifiedAt ?? application.createdAt,
  })
  await saveBasicInfo(tx, updated, input)
  return updated
}
