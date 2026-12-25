import { and, desc, eq } from 'drizzle-orm'
import { loadSignatureImages, sameSignature, schema } from '@vms/core'
import type { Db, SignatureTx, Tx } from '../utils/db'
import { validationError } from '../utils/errors'
import { isRecord, type Input } from '../utils/input'
import { recordPayload } from '../utils/rows'
import { isoOrNull } from '../utils/taipeiTime'
import { SIGNATURE_RULES, validate } from '../utils/validation'
import { list } from '../utils/values'
import { canonicalVenueId, normalizeVenueIds, venueName } from '../utils/venueCatalog'
import { venueIdsOf, type Application } from './applicationForm'
import { basicInfoOf, rowsByApplication } from './applications'
import {
  powerSignatureRecords, saveDeviceSignature, SIGNATURE_SLOTS, signableDevicesOf, type DeviceSignature,
} from './powerSignatures'
import { estimateSourceKey, largeConnectorSupplies, maxAmps } from './powerSupplies'

/**
 * Connecting and disconnecting an activity's power. Venues with
 * large-connector supplies are signed for per device (see powerSignatures);
 * all others have one record per stage here.
 */

type PowerRecord = typeof schema.venueOpsPowers.$inferSelect
type Mode = PowerRecord['mode']

const table = schema.venueOpsPowers

const SIGNATURES = ['electricianSignature', 'facilitySignature', 'applicantSignature', 'managementSignature'] as const

function powerRecordPayload(row: PowerRecord) {
  const payload = recordPayload(table, row)
  // Only the shared record counts for these two; older rows still hold copies.
  if (row.mode !== 'shared') {
    delete payload.applicantSignature
    delete payload.managementSignature
  }
  return payload
}

async function powerRecordOf(applicationId: number, mode: Mode, db: Db): Promise<PowerRecord | undefined> {
  const [row] = await db.select().from(table).where(and(eq(table.applicationId, applicationId), eq(table.mode, mode)))
  return row
}

export async function powerRecordsPayload(applicationId: number, db: Db) {
  const rows = await db.select().from(table).where(eq(table.applicationId, applicationId)).orderBy(desc(table.id))
  await loadSignatureImages(db, 'power', rows)
  return [...rows.map(powerRecordPayload), ...await powerSignatureRecords(applicationId, db)]
}

async function requireNoDevices(application: Application, db: Db) {
  if ((await signableDevicesOf(application.id, db)).length > 0) {
    throw validationError({ sourceKey: ['請指定此活動的大美規電源設備進行簽署。'] })
  }
}

/** Creates or updates the record of a stage, noting when each signature changed. */
async function saveStage(tx: SignatureTx, applicationId: number, mode: Mode, values: Partial<PowerRecord>): Promise<PowerRecord> {
  const existing = await powerRecordOf(applicationId, mode, tx)
  const now = new Date()
  const signatureSavedAt = { ...(existing?.signatureSavedAt as Record<string, string | null> | null) }
  for (const key of SIGNATURES) {
    if (values[key] !== undefined && !sameSignature(existing?.[key] ?? null, values[key])) {
      signatureSavedAt[key] = values[key] ? isoOrNull(now) : null
    }
  }
  const changes = { ...values, signatureSavedAt, timestamp: now, updatedAt: now }
  await tx.signatureFiles.save('power', applicationId, changes, existing)
  if (existing) await tx.update(table).set(changes).where(eq(table.id, existing.id))
  else await tx.insert(table).values({ ...changes, applicationId, mode, createdAt: now })
  const saved = (await powerRecordOf(applicationId, mode, tx))!
  await loadSignatureImages(tx, 'power', [saved])
  return saved
}

/** Saves the whole form of a stage. */
export async function savePowerRecord(tx: SignatureTx, application: Application, input: Input) {
  await requireNoDevices(application, tx)
  const isConnect = input.mode === 'connect'
  const payload = await validate(input, {
    mode: 'required|in:connect,disconnect',
    electricianName: 'nullable|string|max:255',
    electricianPhone: 'nullable|string|max:20',
    phaseR: 'nullable|integer|min:0',
    phaseS: 'nullable|integer|min:0',
    phaseT: 'nullable|integer|min:0',
    needs24Hour: 'nullable|boolean',
    needsOutdoor: 'nullable|boolean',
    electricianSignature: ['required', ...SIGNATURE_RULES],
    facilitySignature: ['required', ...SIGNATURE_RULES],
    applicantSignature: [isConnect && 'required', 'nullable', ...SIGNATURE_RULES],
    managementSignature: [isConnect && 'required', 'nullable', ...SIGNATURE_RULES],
  })

  if (isConnect) {
    const { applicantSignature, managementSignature } = payload
    await saveStage(tx, application.id, 'shared', { applicantSignature, managementSignature })
  } else {
    const connect = await powerRecordOf(application.id, 'connect', tx)
    const shared = await powerRecordOf(application.id, 'shared', tx)
    const isSigned = connect?.electricianSignature && connect.facilitySignature
      && shared?.applicantSignature && shared.managementSignature
    if (!isSigned) throw validationError({ mode: ['請先完成並儲存接電簽名'] })
  }
  const amps = (value: unknown) => (value === null || value === undefined ? null : Number(value))
  return powerRecordPayload(await saveStage(tx, application.id, payload.mode, {
    electricianName: payload.electricianName ?? null,
    electricianPhone: payload.electricianPhone ?? null,
    phaseR: amps(payload.phaseR),
    phaseS: amps(payload.phaseS),
    phaseT: amps(payload.phaseT),
    needs24Hour: Boolean(Number(payload.needs24Hour ?? 0)),
    needsOutdoor: Boolean(Number(payload.needsOutdoor ?? 0)),
    electricianSignature: payload.electricianSignature,
    facilitySignature: payload.facilitySignature,
  }))
}

/** Saves one signature: of a device, or of the activity's single record per stage. */
export async function savePowerSignature(
  tx: SignatureTx, application: Application, input: Input, userId: number, onUpload: (path: string) => void,
) {
  const payload = await validate(input, {
    mode: 'required|in:connect,disconnect,shared',
    venueId: 'required_with:sourceKey|string|max:255',
    sourceKey: 'required_with:venueId|string|max:80',
    key: 'required|string',
    signature: ['required', ...SIGNATURE_RULES],
  })
  if (!Object.hasOwn(SIGNATURE_SLOTS[payload.mode]!, payload.key)) {
    throw validationError({ key: ['此簽名不適用於指定的接拆電階段。'] })
  }
  if (payload.venueId && payload.sourceKey) {
    return saveDeviceSignature(tx, application, payload as DeviceSignature, userId, onUpload)
  }
  await requireNoDevices(application, tx)
  return powerRecordPayload(await saveStage(tx, application.id, payload.mode, { [payload.key]: payload.signature }))
}

const ESTIMATE_FIELDS = ['breakerAmps', 'phaseR', 'phaseS', 'phaseT'] as const

/** Changes what the applicant estimated for one supply. */
export async function savePowerEstimate(tx: Tx, application: Application, input: Input) {
  const payload = await validate(input, {
    venueId: 'required|string',
    sourceKey: 'required|string',
    ...Object.fromEntries(ESTIMATE_FIELDS.map((field) => [field, 'nullable|numeric|min:0'])),
  })
  const venueId = canonicalVenueId(payload.venueId)
  if (!normalizeVenueIds(venueIdsOf(await basicInfoOf(application.id, tx))).includes(venueId)) {
    throw validationError({ venueId: ['指定場地不在此活動的申請場地內。'] })
  }
  const supplies = await largeConnectorSupplies(venueId, tx)
  const supply = supplies.find((row) => row.sourceKey === payload.sourceKey)
  if (!supply) throw validationError({ sourceKey: ['指定的電源設備不屬於此場地的大美規設備。'] })

  const maxAvailableAmps = maxAmps(supply)
  const amps = Object.fromEntries(ESTIMATE_FIELDS.map((field) => {
    const value = payload[field]
    return [field, value === null || value === undefined ? null : Number(value)]
  }))
  if (amps.breakerAmps && maxAvailableAmps !== null && amps.breakerAmps > maxAvailableAmps) {
    throw validationError({ breakerAmps: [`預計配置無熔絲開關規格不可超過此設備的 ${maxAvailableAmps} A。`] })
  }

  const electricities = schema.applicationElectricities
  const electricity = (await rowsByApplication(electricities, [application.id], tx)).get(application.id)
  if (electricity?.needsElectricity !== true) {
    throw validationError({ venueId: ['此活動尚無可修改的用電申請資料。'] })
  }
  const changes = { key: `${venueId}:${supply.sourceKey}`, sourceKey: supply.sourceKey, ...amps }
  const estimates = [...list<Record<string, any>>(electricity.powerEstimates)]
  const index = estimates.findIndex((estimate) => isRecord(estimate)
    && canonicalVenueId(estimate.venueId) === venueId && estimateSourceKey(estimate, supplies) === supply.sourceKey)
  if (index >= 0) estimates[index] = { ...estimates[index], ...changes }
  else estimates.push({ venueId, venueName: venueName(venueId) ?? venueId, ...changes })
  await tx.update(electricities).set({ powerEstimates: estimates, updatedAt: new Date() })
    .where(eq(electricities.id, electricity.id))
  return { venueId, sourceKey: supply.sourceKey, ...amps, maxAvailableAmps }
}
