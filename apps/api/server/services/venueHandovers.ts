import { and, asc, desc, eq, sql, or } from 'drizzle-orm'
import { getDb, loadSignatureImages, schema } from '@vms/core'
import type { Db, SignatureTx } from '../utils/db'
import { httpError, validationError } from '../utils/errors'
import { isRecord, type Input } from '../utils/input'
import { recordPayload } from '../utils/rows'
import { isoOrNull, parseTaipei } from '../utils/taipeiTime'
import { validate } from '../utils/validation'
import { list } from '../utils/values'
import { canonicalVenueId, normalizeVenueIds, venueIdAliases, venueName } from '../utils/venueCatalog'
import { venueIdsOf, type Application } from './applicationForm'
import { basicInfoOf } from './applications'
import { bothSignatures, signatureTimesFor } from './signatureTimes'

/**
 * Handing a venue and its equipment over to the applicant and taking it back:
 * one record per venue and direction, with the checked equipment and both
 * signatures in a JSON sheet.
 */

export type Handover = typeof schema.venueOpsHandovers.$inferSelect
type Mode = Handover['mode']

const table = schema.venueOpsHandovers

/** The equipment fixed in each of the venues, as listed on the sheet. */
export async function equipmentByVenue(venueIds: readonly string[], db: Db) {
  const items = schema.venueEquipmentItems
  const rows = venueIds.length === 0
    ? []
    : await db.select().from(items)
      .where(or(...venueIds.flatMap(venueIdAliases).map((id) => sql`JSON_CONTAINS(${items.venueIds}, ${JSON.stringify(id)})`)))
      .orderBy(asc(items.sortOrder), asc(items.id))
  return new Map(venueIds.map((venueId) => [venueId, rows
    .filter((row) => normalizeVenueIds(row.venueIds).includes(venueId))
    .map((row) => ({
      id: String(row.id),
      sourceVenueName: row.sourceVenueName,
      name: row.equipmentName,
      dimensions: row.dimensions,
      quantity: row.quantity,
      unit: row.unit,
    }))]))
}

/** The sheet as stored, with both signatures present as text. */
function sheetPayload(record: Handover | undefined): Record<string, any> | null {
  const sheet = record?.equipmentHandoverSheet
  return isRecord(sheet) ? { ...sheet, signatures: bothSignatures(sheet.signatures) } : null
}

/** The signatures on the sheet, or of records from before there was one. */
export function handoverSignatures(record: Handover) {
  const sheet = record.equipmentHandoverSheet
  return bothSignatures(isRecord(sheet) && sheet.signatures
    ? sheet.signatures
    : { applicant: record.applicantSignature, venueOps: record.venueOpsSignature })
}

const NO_SIGNATURES = { applicant: '', venueOps: '' }

/** Every venue of the application with its equipment and what has been handed over and returned. */
export async function venueHandoversPayload(application: Application, db: Db = getDb()) {
  const basicInfo = await basicInfoOf(application.id, db)
  const venueIds = normalizeVenueIds(venueIdsOf(basicInfo))
  const equipment = await equipmentByVenue(venueIds, db)
  const records = await db.select().from(table).where(eq(table.applicationId, application.id)).orderBy(desc(table.id))
  await loadSignatureImages(db, 'handover', records)
  return {
    id: String(application.id),
    activityName: basicInfo?.activityName ?? null,
    organizationName: basicInfo?.organizationName ?? null,
    venues: venueIds.map((venueId) => {
      const latest = (mode: Mode) => records.find((row) => row.mode === mode && canonicalVenueId(row.venueId) === venueId)
      const handover = latest('handover')
      const returned = latest('return')
      const items = equipment.get(venueId)!
      return {
        venueId,
        venueName: venueName(venueId) ?? venueId,
        hasEquipment: items.length > 0,
        requiresSignatures: items.length > 0,
        equipment: items,
        handover: handover ? {
          id: String(handover.id),
          venueItemsConfirmed: handover.venueItemsConfirmed,
          cleanupConfirmed: handover.cleanupConfirmed,
          otherNotes: handover.otherNotes,
          timestamp: isoOrNull(handover.timestamp),
        } : null,
        return: returned ? {
          id: String(returned.id),
          cleanupConfirmed: returned.cleanupConfirmed,
          otherNotes: returned.otherNotes,
          timestamp: isoOrNull(returned.timestamp),
          equipmentHandoverSheet: sheetPayload(returned),
          signatures: handoverSignatures(returned),
        } : null,
        equipmentHandoverSheet: sheetPayload(handover),
        signatures: handover ? handoverSignatures(handover) : NO_SIGNATURES,
      }
    }),
  }
}

/** Saves the record of one venue; one the application does not have is ignored. */
async function saveHandover(tx: SignatureTx, application: Application, input: Input, equipment: Awaited<ReturnType<typeof equipmentByVenue>>) {
  const venueId = canonicalVenueId(input.venueId)
  const items = equipment.get(venueId)
  if (!items) return
  const mode: Mode = input.mode === 'return' ? 'return' : 'handover'
  const { otherNotes, timestamp } = await validate(input, { otherNotes: 'nullable|string|max:16000', timestamp: 'nullable|date' })
  const [existing] = await tx.select().from(table)
    .where(and(eq(table.applicationId, application.id), eq(table.mode, mode), eq(table.venueId, venueId)))

  const sheet = isRecord(input.equipmentHandoverSheet) ? input.equipmentHandoverSheet : {}
  const signatures = bothSignatures(sheet.signatures ?? input.signatures)
  const completed = Boolean(mode === 'return' ? input.cleanupConfirmed : sheet.completed ?? input.completed)
  if (completed && items.length > 0 && (!signatures.applicant || !signatures.venueOps)) {
    throw httpError(422, mode === 'return'
      ? '場地點回完成時，活動單位、場務皆需簽名。'
      : '場地設備點交完成時，活動單位、場務皆需簽名。')
  }

  const now = new Date()
  const values = {
    venueItemsConfirmed: mode === 'handover' && Boolean(input.venueItemsConfirmed),
    cleanupConfirmed: Boolean(input.cleanupConfirmed),
    otherNotes: otherNotes ?? null,
    equipmentHandoverSheet: {
      version: Math.trunc(Number(sheet.version ?? 1)) || 0,
      completed,
      items: Array.isArray(sheet.items) ? sheet.items : items,
      signatures,
      signatureSavedAt: await signatureTimesFor(sheet, signatures, existing?.equipmentHandoverSheet),
    },
    applicantSignature: signatures.applicant,
    venueOpsSignature: signatures.venueOps,
    timestamp: parseTaipei(timestamp) ?? now,
    updatedAt: now,
  }
  await tx.signatureFiles.save('handover', application.id, values, existing)
  let id = existing?.id
  if (id !== undefined) await tx.update(table).set(values).where(eq(table.id, id))
  else [{ insertId: id }] = await tx.insert(table).values({ ...values, applicationId: application.id, venueId, mode, createdAt: now })
  return id
}

async function equipmentOf(application: Application, db: Db) {
  return equipmentByVenue(normalizeVenueIds(venueIdsOf(await basicInfoOf(application.id, db))), db)
}

/** Saves the venues sent in `venues`. */
export async function saveHandovers(tx: SignatureTx, application: Application, venues: unknown) {
  const equipment = await equipmentOf(application, tx)
  for (const venue of list(venues).filter(isRecord)) await saveHandover(tx, application, venue, equipment)
}

/** Saves a single venue and returns its record. */
export async function saveHandoverRecord(tx: SignatureTx, application: Application, input: Input) {
  const id = await saveHandover(tx, application, input, await equipmentOf(application, tx))
  if (id === undefined) throw validationError({ venueId: ['指定場地不在此活動的申請場地內。'] })
  const [row] = await tx.select().from(table).where(eq(table.id, id))
  await loadSignatureImages(tx, 'handover', [row!])
  return handoverRecordPayload(row!)
}

export function handoverRecordPayload(record: Handover) {
  return { ...recordPayload(table, record), equipmentHandoverSheet: sheetPayload(record) }
}
