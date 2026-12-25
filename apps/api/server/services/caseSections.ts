import { setResponseStatus, type H3Event } from 'h3'
import { desc, eq } from 'drizzle-orm'
import { getDb, loadSignatureImages, schema } from '@vms/core'
import type { Db, SignatureTx } from '../utils/db'
import { httpError } from '../utils/errors'
import type { Input } from '../utils/input'
import { withLock } from '../utils/lock'
import type { Application } from './applicationForm'
import { changeScopedCase } from './caseAccess'
import { addCharge, chargePayload } from './charges'
import { borrowSheetOf, borrowSheetPayload, saveBorrowSheet } from './equipmentBorrowing'
import { powerRecordsPayload, savePowerRecord } from './powerRecords'
import { inspectionsPayload, saveInspection } from './safetyInspectionWrites'
import { handoverRecordPayload, saveHandoverRecord } from './venueHandovers'
import { createViolation, VIOLATION_NUMBER_LOCK, violationRecordPayload } from './violations'

/** The records staff keep on site, each kind under its own name in the URL. */

interface Section {
  read: (applicationId: number, db: Db) => Promise<unknown>
  save: (tx: SignatureTx, application: Application, input: Input) => Promise<unknown>
}

const { venueOpsCharges, venueOpsHandovers, venueOpsViolations } = schema

const SECTIONS: Record<string, Section> = {
  handover: {
    read: async (id, db) => {
      const rows = await db.select().from(venueOpsHandovers)
        .where(eq(venueOpsHandovers.applicationId, id)).orderBy(desc(venueOpsHandovers.id))
      await loadSignatureImages(db, 'handover', rows)
      return rows.map(handoverRecordPayload)
    },
    save: saveHandoverRecord,
  },
  power: { read: powerRecordsPayload, save: savePowerRecord },
  safety: { read: inspectionsPayload, save: saveInspection },
  equipment: {
    read: async (id, db) => {
      const sheet = await borrowSheetOf(id, db)
      if (!sheet) return {}
      await loadSignatureImages(db, 'equipment', [sheet])
      return borrowSheetPayload(sheet)
    },
    save: async (tx, application, input) => borrowSheetPayload(await saveBorrowSheet(tx, application, input)),
  },
  charges: {
    read: async (id, db) => (await db.select().from(venueOpsCharges)
      .where(eq(venueOpsCharges.applicationId, id)).orderBy(desc(venueOpsCharges.id))).map(chargePayload),
    save: addCharge,
  },
  violation: {
    read: async (id, db) => {
      const rows = await db.select().from(venueOpsViolations)
        .where(eq(venueOpsViolations.applicationId, id)).orderBy(desc(venueOpsViolations.id))
      await loadSignatureImages(db, 'violation', rows)
      return rows.map(violationRecordPayload)
    },
    save: async (tx, application, input) => violationRecordPayload(await createViolation(tx, application, input)),
  },
}

/** 404 for a name that is not one of these. */
export function requireSection(name: string | undefined): Section {
  if (name === undefined || !Object.hasOwn(SECTIONS, name)) throw httpError(404, `未知的區段: ${name ?? ''}`)
  return SECTIONS[name]!
}

export function readSection(application: Application, name: string | undefined) {
  return requireSection(name).read(application.id, getDb())
}

/** Saves the request's body to a section of the case in the URL; answers 201 with the record. */
export async function saveSectionOf(event: H3Event, name: string | undefined) {
  const section = requireSection(name)
  const save = () => changeScopedCase(event, section.save)
  const record = name === 'violation'
    ? await withLock(VIOLATION_NUMBER_LOCK, '其他人員正在開立單據，請稍後再試。', save)
    : await save()
  setResponseStatus(event, 201)
  return record
}
