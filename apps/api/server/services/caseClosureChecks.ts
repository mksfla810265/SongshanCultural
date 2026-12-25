import { asc, eq } from 'drizzle-orm'
import { loadSignatureImages, schema } from '@vms/core'
import type { Db } from '../utils/db'
import { isRecord } from '../utils/input'
import { isBlank } from '../utils/values'
import { canonicalVenueId, normalizeVenueIds, venueName } from '../utils/venueCatalog'
import { venueIdsOf, type Application, type Sections } from './applicationForm'
import { sectionsOf } from './applications'
import { entrySignature, type DoorAccessEntry } from './doorAccess'
import { scheduledDates } from './doorAccessSchedule'
import { borrowSheetOf } from './equipmentBorrowing'
import { powerSignatureRecords, signableDevices, SIGNATURE_SLOTS } from './powerSignatures'
import {
  failedKeys, inspectionLabel, inspectionNumber, inspectionRows, inspectionSignatures, latestInspections,
} from './safetyInspections'
import { equipmentByVenue, handoverSignatures, type Handover } from './venueHandovers'

/** What must be done and signed before a case can go to the manager for closing. */

const VENUE_SIGNERS = { applicant: '活動單位', venueOps: '場務單位' }

/** A line naming what is wrong with a record, or nothing when it is complete. */
function issuesOf(title: string, signatures: unknown, signers: Record<string, string>, details: string[] = []): string[] {
  const signed = isRecord(signatures) ? signatures : {}
  const missing = Object.keys(signers).filter((key) => isBlank(signed[key])).map((key) => signers[key])
  const problems = missing.length > 0 ? [...details, `缺少簽名（${missing.join('、')}）`] : details
  return problems.length > 0 ? [`${title}：${problems.join('，')}`] : []
}

/** Whether the staff ticked off the equipment (handover) or the cleaned-up venue (return). */
export function isHandoverConfirmed(record: Handover): boolean {
  if (record.mode === 'return') return record.cleanupConfirmed
  const sheet = isRecord(record.equipmentHandoverSheet) ? record.equipmentHandoverSheet : {}
  return record.venueItemsConfirmed && (sheet.completed ?? true) === true
}

async function handoverIssues(applicationId: number, venueIds: readonly string[], db: Db): Promise<string[]> {
  const table = schema.venueOpsHandovers
  const rows = await db.select().from(table).where(eq(table.applicationId, applicationId)).orderBy(asc(table.id))
  await loadSignatureImages(db, 'handover', rows)
  const records = new Map(rows.map((row) => [`${canonicalVenueId(row.venueId)}:${row.mode}`, row]))
  const equipment = await equipmentByVenue(venueIds, db)
  return venueIds.filter((venueId) => equipment.get(venueId)!.length > 0).flatMap((venueId) =>
    ([['handover', '點交'], ['return', '點回']] as const).flatMap(([mode, label]) => {
      const title = `${venueName(venueId) ?? venueId} ${label}`
      const record = records.get(`${venueId}:${mode}`)
      if (!record) return [`${title}尚未完成紀錄`]
      return issuesOf(title, handoverSignatures(record), VENUE_SIGNERS, isHandoverConfirmed(record) ? [] : ['尚未完成確認'])
    }))
}

const POWER_STAGES: Record<string, string> = { connect: '接電', disconnect: '拆電', shared: '用電確認' }

async function powerIssues(applicationId: number, sections: Sections, db: Db): Promise<string[]> {
  const devices = await signableDevices(sections.basicInfo, sections.electricity, db)
  if (devices.length === 0) return []
  const records = await powerSignatureRecords(applicationId, db)
  return devices.flatMap(({ venueId, sourceKey, title }) => Object.entries(SIGNATURE_SLOTS).flatMap(([mode, signers]) => {
    const record = records.find((item) => item.venueId === venueId && item.sourceKey === sourceKey && item.mode === mode)
    return issuesOf(`大美規接拆電 ${title}（${POWER_STAGES[mode]}）`, record, signers)
  }))
}

async function doorAccessIssues(applicationId: number, sections: Sections, venueIds: readonly string[], db: Db): Promise<string[]> {
  const table = schema.venueOpsDoorAccessEntries
  const entries = await db.select().from(table).where(eq(table.applicationId, applicationId)).orderBy(asc(table.id))
  await loadSignatureImages(db, 'door', entries)
  return venueIds.flatMap((venueId) => {
    const stored = new Map<string, DoorAccessEntry>()
    for (const entry of entries) {
      if (canonicalVenueId(entry.venueId) === venueId) stored.set(entry.usageDate, entry)
    }
    const extraDates = [...stored.values()].filter((entry) => entry.isExtra).map((entry) => entry.usageDate)
    const dates = new Set([...scheduledDates(sections.basicInfo, venueId).keys(), ...extraDates])
    return [...dates].sort().flatMap((date) => {
      const title = `開關門紀錄 ${venueName(venueId) ?? venueId} ${date}`
      const entry = stored.get(date)
      if (!entry) return [`${title} 尚未登錄`]
      const lacksTimes = !entry.notEntered && (!entry.actualEntryTime || !entry.actualExitTime)
      return issuesOf(title, {
        applicant: entrySignature(entry, 'applicant').signature,
        venueOps: entrySignature(entry, 'venueAcceptance').signature,
      }, VENUE_SIGNERS, lacksTimes ? ['尚未登錄實際進離場時間'] : [])
    })
  })
}

async function safetyIssues(applicationId: number, sections: Sections, venueIds: readonly string[], db: Db): Promise<string[]> {
  const inspections = latestInspections(await inspectionRows(applicationId, db))
  await loadSignatureImages(db, 'safety', inspections)
  const numbers = new Set(inspections.map(inspectionNumber))
  const isExpected = venueIds.length > 0 || inspections.length > 0 || sections.inspection?.safetyInspectionTime
  return [
    ...(isExpected && !numbers.has(0) ? ['安全檢查 初檢尚未完成'] : []),
    ...inspections.flatMap((row) => {
      const next = inspectionNumber(row) + 1
      return [
        ...issuesOf(`安全檢查 ${inspectionLabel(row)}`, inspectionSignatures(row), { applicant: '申請單位', venueOps: '場務單位' }),
        ...(failedKeys(row).length > 0 && !numbers.has(next) ? [`安全檢查 第${next}次複檢尚未完成`] : []),
      ]
    }),
  ]
}

async function equipmentIssues(applicationId: number, db: Db): Promise<string[]> {
  const record = await borrowSheetOf(applicationId, db)
  if (!record) return []
  await loadSignatureImages(db, 'equipment', [record])
  const sheet = isRecord(record.equipmentBorrowSheet) ? record.equipmentBorrowSheet : {}
  const signatures = isRecord(sheet.signatures) ? sheet.signatures : {}
  const isOutstanding = !isBlank(record.items)
  const isUnused = isBlank(sheet.operations) && !isOutstanding && isBlank(signatures.applicant) && isBlank(signatures.venueOps)
  return isUnused ? [] : issuesOf('設備借用單', signatures, VENUE_SIGNERS, [
    ...(isOutstanding ? ['設備尚未全數歸還'] : []),
    ...(record.returnCompleted ? [] : ['尚未確認歸還完成']),
  ])
}

async function violationIssues(applicationId: number, db: Db): Promise<string[]> {
  const table = schema.venueOpsViolations
  const rows = await db.select().from(table).where(eq(table.applicationId, applicationId)).orderBy(asc(table.id))
  await loadSignatureImages(db, 'violation', rows)
  return rows.flatMap((row) => {
    const isContract = row.documentType === 'contract'
    const number = (isContract ? row.contractNumber : row.advisoryNumber) || `#${row.id}`
    return issuesOf(`${isContract ? '履約單' : '勸導單'} ${number}`, row.signatures, {
      reinspectionPerson: '場務單位',
      representative: isContract ? '履約單位' : '申請單位',
    })
  })
}

/** Everything still to be done, one line each. */
export async function incompleteItems(application: Application, db: Db): Promise<string[]> {
  const { id } = application
  const sections = (await sectionsOf([id], db, ['basicInfo', 'electricity', 'inspection'])).get(id)!
  const venueIds = normalizeVenueIds(venueIdsOf(sections.basicInfo))
  return [
    ...await handoverIssues(id, venueIds, db),
    ...await powerIssues(id, sections, db),
    ...await doorAccessIssues(id, sections, venueIds, db),
    ...await safetyIssues(id, sections, venueIds, db),
    ...await equipmentIssues(id, db),
    ...await violationIssues(id, db),
  ]
}
