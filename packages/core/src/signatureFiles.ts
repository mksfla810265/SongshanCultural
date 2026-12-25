import { createHash, randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import { CONTAINERS, getContainer } from './blob.ts'
import { getDb, type Db, type Tx } from './db/client.ts'
import * as schema from './db/schema.ts'

/** Only these fields may contain a signature reference. Never resolve arbitrary input or other JSON fields. */
export const signatureTables = {
  safety: schema.venueOpsSafeties,
  handover: schema.venueOpsHandovers,
  equipment: schema.activityEquipmentBorrowSheets,
  power: schema.venueOpsPowers,
  door: schema.venueOpsDoorAccessEntries,
  violation: schema.venueOpsViolations,
  closure: schema.caseClosures,
  security: schema.securityDoorConfirms,
}

export type SignatureKind = keyof typeof signatureTables
type Row = { applicationId?: number | null; createdAt?: Date | null }
type Field = { target: Record<string, unknown>; key: string; column: string; slot: string }

const columns = {
  safety: ['applicantSignature'],
  handover: ['applicantSignature', 'venueOpsSignature'],
  equipment: ['applicantSignature'],
  power: ['electricianSignature', 'facilitySignature', 'applicantSignature', 'managementSignature'],
  door: ['applicantSignature', 'venueAcceptanceSignature', 'notEnteredApplicantSignature', 'notEnteredVenueAcceptanceSignature'],
  violation: [],
  closure: ['applicantSignature'],
  security: ['applicantSignature'],
}

const sheets = {
  safety: 'failureReasons',
  handover: 'equipmentHandoverSheet',
  equipment: 'equipmentBorrowSheet',
}

export function signatureFields(kind: SignatureKind, row: object): Field[] {
  const fields: Field[] = []
  function field(target: unknown, key: string, column: string, slot: string) {
    if (target && typeof target === 'object' && Object.hasOwn(target, key)) {
      fields.push({ target: target as Record<string, unknown>, key, column, slot })
    }
  }
  for (const key of columns[kind]) field(row, key, key, key.replace(/Signature$/, ''))
  const values = row as Record<string, unknown>
  if (kind === 'violation') {
    for (const key of ['reinspectionPerson', 'representative']) field(values.signatures, key, 'signatures', key)
  } else if (kind === 'safety' || kind === 'handover' || kind === 'equipment') {
    const column = sheets[kind]
    const sheet = values[column] as { signatures?: unknown } | null
    for (const key of ['applicant', 'venueOps']) field(sheet?.signatures, key, column, key)
  }
  return fields
}

const table = schema.signatures
const prefix = 'data:image/png;base64,'
const isReference = (value: unknown): value is string => typeof value === 'string' && value.startsWith('sig_form_')
const digest = (image: string) => createHash('sha256').update(image).digest('hex')
const context = (kind: SignatureKind, slot: string) => `form:${kind}:${slot}`

/** The random part gives each record independent ownership. The digest detects unchanged submissions. */
export function sameSignature(previous: unknown, image: string | null) {
  return previous === image || (image !== null && isReference(previous) && previous.endsWith('_' + digest(image)))
}

export class InvalidSignatureError extends Error {}

function pngBytes(image: string, legacy: boolean) {
  if (image.startsWith(prefix) && (legacy || image.length <= 3_000_000)) {
    const encoded = image.slice(prefix.length)
    const bytes = Buffer.from(encoded, 'base64')
    if (bytes.toString('base64') === encoded && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return bytes
  }
  throw new InvalidSignatureError('簽名須為有效的 PNG 圖片。')
}

/** Refuse missing or misassigned images instead of treating a broken reference as a completed signature. */
export async function loadSignatureImages(db: Db, kind: SignatureKind, rows: readonly Row[]) {
  const pending = new Map<string, Field[]>()
  if (!rows.length) return
  const applicationId = rows[0]!.applicationId ?? null
  for (const row of rows) {
    if ((row.applicationId ?? null) !== applicationId) throw new Error('Cannot mix applications when loading signatures')
    for (const field of signatureFields(kind, row)) {
      const value = field.target[field.key]
      if (!isReference(value)) continue // Legacy inline image or unsigned.
      const fields = pending.get(value) ?? []
      fields.push(field)
      pending.set(value, fields)
    }
  }
  if (!pending.size) return
  const records = await db.select().from(table).where(inArray(table.id, [...pending.keys()]))
  if (records.length !== pending.size) throw new Error('Missing signature metadata')
  for (let offset = 0; offset < records.length; offset += 8) {
    await Promise.all(records.slice(offset, offset + 8).map(async (record) => {
      const fields = pending.get(record.id)!
      if (record.applicationId !== applicationId || fields.some(({ slot }) => record.context !== context(kind, slot))) {
        throw new Error('Signature ownership mismatch')
      }
      const bytes = await getContainer(CONTAINERS.signatures).getBlobClient(record.path).downloadToBuffer()
      const image = prefix + bytes.toString('base64')
      if (!sameSignature(record.id, image)) throw new Error('Signature content mismatch')
      for (const { target, key } of fields) target[key] = image
    }))
  }
}

function references(kind: SignatureKind, row: object) {
  return new Set(signatureFields(kind, row).map(({ target, key }) => target[key]).filter(isReference))
}

function signatureFiles(tx: Tx, userId: number | null, uploaded: string[], retired: string[]) {
  async function remove(kind: SignatureKind, row: Row, keep = new Set<string>()) {
    for (const id of references(kind, row)) {
      if (keep.has(id)) continue
      const [record] = await tx.select().from(table).where(eq(table.id, id))
      if (record?.applicationId !== (row.applicationId ?? null) || !record.context?.startsWith(`form:${kind}:`)) {
        throw new Error('Signature ownership mismatch')
      }
      await tx.delete(table).where(eq(table.id, id))
      retired.push(record.path)
    }
  }

  /** Replace inline images in the values about to be written. Aliases on the same row share one file. */
  async function save(kind: SignatureKind, applicationId: number | null, values: object, previous?: Row | null, legacyDate?: Date) {
    if (previous && (previous.applicationId ?? null) !== applicationId) throw new Error('Signature ownership mismatch')
    const images = new Map<string, string>()
    for (const { target, key, slot } of previous ? signatureFields(kind, previous) : []) {
      const id = target[key]
      if (isReference(id)) images.set(slot + ':' + id.slice(id.lastIndexOf('_') + 1), id)
    }
    for (const { target, key, slot } of signatureFields(kind, values)) {
      const image = target[key]
      if (image === null || image === '') continue
      if (legacyDate && !(typeof image === 'string' && image.startsWith(prefix))) continue
      if (typeof image !== 'string') throw new InvalidSignatureError('簽名須為有效的 PNG 圖片。')
      const hash = digest(image)
      const cacheKey = slot + ':' + hash
      let id = images.get(cacheKey)
      if (!id) {
        const bytes = pngBytes(image, !!legacyDate)
        id = `sig_form_${randomUUID()}_${hash}`
        const path = `signatures/${kind}/${randomUUID()}.png`
        const blob = getContainer(CONTAINERS.signatures).getBlockBlobClient(path)
        await blob.uploadData(bytes, { blobHTTPHeaders: { blobContentType: 'image/png' }, conditions: { ifNoneMatch: '*' } })
        uploaded.push(path)
        if (legacyDate && !(await blob.downloadToBuffer()).equals(bytes)) throw new Error('Signature upload verification failed')
        const now = new Date()
        await tx.insert(table).values({
          id, applicationId, context: context(kind, slot), path, signedBy: userId, createdAt: legacyDate ?? now, updatedAt: now,
        })
        images.set(cacheKey, id)
      }
      target[key] = id
    }
    if (previous) await remove(kind, previous, references(kind, { ...previous, ...values }))
  }

  async function backfill(kind: SignatureKind, row: Row) {
    const changes: Record<string, unknown> = {}
    for (const { target, key, column } of signatureFields(kind, row)) {
      const image = target[key]
      if (typeof image === 'string' && image.startsWith(prefix)) changes[column] = (row as Record<string, unknown>)[column]
    }
    await save(kind, row.applicationId ?? null, changes, undefined, row.createdAt ?? new Date())
    Object.assign(row, changes)
    return changes
  }

  return { save, remove, backfill }
}

export type SignatureTx = Tx & { signatureFiles: ReturnType<typeof signatureFiles> }

/** Only delete replaced files after commit. Unreferenced files left by an outage are swept by delete-stray-blobs. */
export async function signatureTransaction<T>(userId: number | null, task: (tx: SignatureTx) => Promise<T>): Promise<T> {
  const uploaded: string[] = []
  const retired: string[] = []
  let cleanup = uploaded
  try {
    const result = await getDb().transaction(async (tx) => {
      const files = signatureFiles(tx, userId, uploaded, retired)
      const value = await task(Object.assign(tx, { signatureFiles: files }))
      cleanup = [] // If COMMIT itself fails its outcome can be uncertain. Leave cleanup to the scheduler.
      return value
    })
    cleanup = retired
    return result
  } finally {
    for (const path of cleanup) {
      try {
        await getContainer(CONTAINERS.signatures).getBlobClient(path).deleteIfExists()
      } catch (error) {
        console.error('[signature] deferred file cleanup', error)
      }
    }
  }
}
