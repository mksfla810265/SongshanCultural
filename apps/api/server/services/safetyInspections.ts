import { desc, eq } from 'drizzle-orm'
import { schema } from '@vms/core'
import type { Db } from '../utils/db'
import { isRecord } from '../utils/input'
import { list } from '../utils/values'

/**
 * Safety inspections: an initial inspection, then a reinspection for as long
 * as something still needs improving. The details are a JSON document in
 * failure_reasons; the oldest rows hold only a list of failed items there.
 */

export type SafetyInspection = typeof schema.venueOpsSafeties.$inferSelect

export const CHECKLIST_LABELS: Record<string, string> = {
  fireExtinguisher: '確認滅火器數量',
  fireHydrantExposed: '消防栓箱均完整露出，箱門可以全開',
  fireHydrantAccessDoor: '消防栓箱前設有尺寸足夠之合格活動門，並加上告示牌',
  flameRetardantLabels: '室內需要防焰的物件均配有防焰標章',
  mainAisleWidth: '確認主走道寬度符合園區安全規範要求',
  exitSigns: '逃生指示燈位置均安裝正確',
  machineRoomClearance: '機房／電箱前均淨空',
  outdoorPermeableCanvas: '戶外主視覺的帆布確認是透風帆布',
  pathwayWiringSecured: '行經過道處的走線均已固定',
  outdoorInstallationStable: '戶外裝置穩固、不搖晃',
  other: '其他',
}

export const CHECKLIST_KEYS = Object.keys(CHECKLIST_LABELS)

/** Items that also record a quantity. */
export const QUANTITY_KEYS: readonly string[] = ['fireExtinguisher', 'flameRetardantLabels']

/** Items that may be marked as not applicable. */
export const NOT_APPLICABLE_KEYS: readonly string[] = ['outdoorPermeableCanvas', 'outdoorInstallationStable', 'other']

const LEGACY_FAILURES: Record<string, string> = {
  fireExtinguisher: 'fireExtinguisher',
  flameRetardant: 'flameRetardantLabels',
  fireHose: 'fireHydrantExposed',
  emergencyExit: 'exitSigns',
  machineRoom: 'machineRoomClearance',
  wireSafety: 'pathwayWiringSecured',
  other: 'other',
}

export interface ChecklistItem {
  status: string | null
  quantity: number | null
  note: string | null
}

function details(row: SafetyInspection): Record<string, any> {
  return isRecord(row.failureReasons) ? row.failureReasons : {}
}

function legacyFailedKeys(row: SafetyInspection): string[] {
  return [...new Set(list(row.failureReasons)
    .map((key) => (typeof key === 'string' ? LEGACY_FAILURES[key] : undefined))
    .filter((key): key is string => key !== undefined))]
}

export function inspectionType(row: SafetyInspection): 'initial' | 'reinspection' {
  return details(row).inspectionType === 'reinspection' ? 'reinspection' : 'initial'
}

/** 0 for the initial inspection, then 1, 2, ... */
export function inspectionNumber(row: SafetyInspection): number {
  return inspectionType(row) === 'initial' ? 0 : Math.max(1, Math.trunc(Number(details(row).inspectionNumber ?? 1)) || 0)
}

/** The newest row of each inspection, the initial one first; `rows` must be newest first. */
export function latestInspections(rows: readonly SafetyInspection[]): SafetyInspection[] {
  const latest = new Map<number, SafetyInspection>()
  for (const row of rows) {
    if (!latest.has(inspectionNumber(row))) latest.set(inspectionNumber(row), row)
  }
  return [...latest.values()].sort((a, b) => inspectionNumber(a) - inspectionNumber(b))
}

/** All rows of a case, newest first. */
export async function inspectionRows(applicationId: number, db: Db): Promise<SafetyInspection[]> {
  return db.select().from(schema.venueOpsSafeties)
    .where(eq(schema.venueOpsSafeties.applicationId, applicationId))
    .orderBy(desc(schema.venueOpsSafeties.id))
}

export function inspectionLabel(row: SafetyInspection): string {
  return inspectionType(row) === 'initial' ? '初檢' : `第${inspectionNumber(row)}次複檢`
}

export function checklistOf(row: SafetyInspection): Record<string, ChecklistItem> {
  const { checklist } = details(row)
  if (checklist && typeof checklist === 'object') return checklist
  const failed = legacyFailedKeys(row)
  return Object.fromEntries(CHECKLIST_KEYS.map((key) => [key, {
    status: row.passed ? 'passed' : failed.includes(key) ? 'failed' : null,
    quantity: null,
    note: key === 'other' ? row.otherNotes : null,
  }]))
}

export function failedKeys(row: SafetyInspection): string[] {
  const { failedKeys: keys } = details(row)
  if (!Array.isArray(keys)) return legacyFailedKeys(row)
  return keys.filter((key) => typeof key === 'string' && Object.hasOwn(CHECKLIST_LABELS, key))
}

export function photoFileIds(row: SafetyInspection): string[] {
  return list<string>(details(row).photoFileIds)
}

export function inspectionSignatures(row: SafetyInspection): { applicant: string; venueOps: string } {
  const { signatures } = details(row)
  return {
    applicant: typeof signatures?.applicant === 'string' ? signatures.applicant : row.applicantSignature ?? '',
    venueOps: typeof signatures?.venueOps === 'string' ? signatures.venueOps : '',
  }
}

export function signatureTimes(row: SafetyInspection): Record<string, string | null> {
  return details(row).signatureSavedAt ?? {}
}
