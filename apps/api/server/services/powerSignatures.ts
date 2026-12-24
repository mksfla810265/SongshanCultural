import { createHash, randomUUID } from 'node:crypto'
import { and, asc, eq, inArray, like } from 'drizzle-orm'
import { CONTAINERS, schema } from '@vms/core'
import { putBlob, readBlob } from '../utils/blobs'
import type { Db, Tx } from '../utils/db'
import { validationError } from '../utils/errors'
import { isoOrNull } from '../utils/taipeiTime'
import { canonicalVenueId, normalizeVenueIds, venueName } from '../utils/venueCatalog'
import { venueIdsOf, type Application, type BasicInfo, type Sections } from './applicationForm'
import { rowsByApplication, basicInfoOf } from './applications'
import { LARGE_CONNECTOR, suppliesByVenue } from './powerSupplies'

/**
 * Signatures for connecting and disconnecting each large-connector power
 * supply. The images are blobs; a row's context says what was signed.
 */

/** Who signs at each stage. "shared" covers both connecting and disconnecting. */
export const SIGNATURE_SLOTS: Record<string, Record<string, string>> = {
  connect: { electricianSignature: '申請單位的接電檢核人', facilitySignature: '園區設備承商接電檢核人' },
  disconnect: { electricianSignature: '申請單位的拆電檢核人', facilitySignature: '園區設備承商拆電檢核人' },
  shared: { applicantSignature: '申請單位', managementSignature: '場務單位' },
}

const CONTEXT_PREFIX = 'venue-ops-power:'
const IMAGE_PREFIX = 'data:image/png;base64,'

const table = schema.signatures
type Signature = typeof table.$inferSelect

export interface PowerDevice {
  venueId: string
  sourceKey: string
  title: string
}

/** The supplies of the application's venues that need signing for; none when it does not use electricity. */
export async function signableDevices(
  basicInfo: BasicInfo | null,
  electricity: Sections['electricity'],
  db: Db,
): Promise<PowerDevice[]> {
  if (!electricity || electricity.needsElectricity === false) return []
  const venueIds = normalizeVenueIds(venueIdsOf(basicInfo))
  const supplies = await suppliesByVenue(venueIds, db)
  return venueIds.flatMap((venueId) => (supplies.get(venueId) ?? [])
    .filter((supply) => supply.connector === LARGE_CONNECTOR)
    .map((supply, index) => ({
      venueId,
      sourceKey: supply.sourceKey,
      title: `${venueName(venueId) ?? venueId}｜第${['一', '二', '三', '四'][index] ?? index + 1}電源供應設備`,
    })))
}

export async function signableDevicesOf(applicationId: number, db: Db): Promise<PowerDevice[]> {
  const electricity = (await rowsByApplication(schema.applicationElectricities, [applicationId], db)).get(applicationId)
  return signableDevices(await basicInfoOf(applicationId, db), electricity ?? null, db)
}

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')
const contextOf = (mode: string, key: string, venueId: string, sourceKey: string) =>
  CONTEXT_PREFIX + [mode, key, venueId, sourceKey].join(':')
const signatureId = (applicationId: number, context: string) => `sig_power_${sha256(`${applicationId}:${context}`)}`

/** One record per device and stage, holding the signatures given so far. */
async function signatureRecords(rows: readonly Signature[]) {
  const records = new Map<string, Record<string, any>>()
  const images = await Promise.all(rows.map((row) => readBlob(CONTAINERS.signatures, row.path)))
  rows.forEach((row, index) => {
    const context = row.context ?? ''
    const [mode, key, venueId, ...rest] = context.slice(CONTEXT_PREFIX.length).split(':')
    if (row.id !== signatureId(row.applicationId!, context) || !SIGNATURE_SLOTS[mode!]?.[key!] || rest.length === 0) return

    const sourceKey = rest.join(':')
    const recordKey = `${venueId}:${sourceKey}:${mode}`
    if (!records.has(recordKey)) {
      const id = `power_${sha256(`${row.applicationId}:${recordKey}`)}`
      records.set(recordKey, { id, mode, venueId, sourceKey, signatureSavedAt: {} })
    }
    const image = images[index]
    if (!image) return
    const record = records.get(recordKey)!
    record[key!] = IMAGE_PREFIX + image.toString('base64')
    record.signatureSavedAt[key!] = isoOrNull(row.createdAt)
  })
  return [...records.values()]
}

export async function powerSignatureRecords(applicationId: number, db: Db) {
  return signatureRecords(await db.select().from(table)
    .where(and(eq(table.applicationId, applicationId), like(table.context, `${CONTEXT_PREFIX}%`)))
    .orderBy(asc(table.createdAt), asc(table.id)))
}

export interface DeviceSignature {
  venueId: string
  sourceKey: string
  mode: string
  key: string
  signature: string
}

/**
 * Stores a signature for one device and returns the device's record for that
 * stage. One that is already there is kept. `onUpload` receives the path of
 * the new image, to delete should the transaction fail.
 */
export async function saveDeviceSignature(
  tx: Tx, application: Application, input: DeviceSignature, userId: number, onUpload: (path: string) => void,
) {
  const venueId = canonicalVenueId(input.venueId)
  const { mode, key, sourceKey } = input
  const base64 = input.signature.slice(IMAGE_PREFIX.length)
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw validationError({ signature: ['簽名圖片格式不正確。'] })

  const devices = await signableDevicesOf(application.id, tx)
  if (!devices.some((device) => device.venueId === venueId && device.sourceKey === sourceKey)) {
    throw validationError({ sourceKey: ['指定的電源設備不在此活動可簽署的大美規設備內。'] })
  }

  const context = contextOf(mode, key, venueId, sourceKey)
  const id = signatureId(application.id, context)
  const [existing] = await tx.select({ id: table.id }).from(table).where(eq(table.id, id))
  if (!existing) {
    const path = `signatures/venue-ops-power/${randomUUID()}.png`
    onUpload(path)
    await putBlob(CONTAINERS.signatures, path, Buffer.from(base64, 'base64'), 'image/png')
    const now = new Date()
    await tx.insert(table).values({
      id, context, path, applicationId: application.id, signedBy: userId, createdAt: now, updatedAt: now,
    })
  }

  const contexts = Object.keys(SIGNATURE_SLOTS[mode]!).map((slot) => contextOf(mode, slot, venueId, sourceKey))
  const [record] = await signatureRecords(await tx.select().from(table)
    .where(and(eq(table.applicationId, application.id), inArray(table.context, contexts))))
  return record!
}
