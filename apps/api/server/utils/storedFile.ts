import { randomInt } from 'node:crypto'
import type { Readable } from 'node:stream'
import { createError, getRouterParam, removeResponseHeader, sendStream, setHeader, type H3Event } from 'h3'
import { and, eq, inArray, or, sql } from 'drizzle-orm'
import type { MySqlColumn, MySqlTable } from 'drizzle-orm/mysql-core'
import { CONTAINERS, getContainer, getDb, schema, toTaipeiIsoString } from '@vms/core'
import type { SessionUser } from './authUser'
import { requireSessionUser } from './session'
import { ALLOWED_UPLOAD_MIME_TYPES } from './uploadValidation'

/**
 * Uploaded files: metadata in uploaded_files, bytes in the private
 * "attachments" Blob container under uploaded_files.path. Browsers only ever
 * reach the bytes through /api/files/{id}/view and /download, which check
 * access and set the response headers here.
 */

export type StoredFile = typeof schema.uploadedFiles.$inferSelect

/** file_ + 16 lowercase letters/digits, as the Laravel backend made them. */
export const FILE_ID_PATTERN = /^file_[a-z0-9]{16}$/

const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

/** A new file id in the format above. */
export function newFileId(): string {
  let id = 'file_'
  for (let i = 0; i < 16; i++) id += ID_ALPHABET[randomInt(ID_ALPHABET.length)]
  return id
}

type Disposition = 'inline' | 'attachment'

/** What the browser gets about a file (UploadController::payload, plus name/downloadUrl). */
export function filePayload(file: StoredFile) {
  const missing = file.purgedAt !== null
  return {
    fileId: file.id,
    id: file.id,
    filename: file.filename,
    name: file.filename,
    size: Number(file.size),
    mimeType: file.mimeType,
    url: missing ? null : `/api/files/${file.id}/view`,
    downloadUrl: missing ? undefined : `/api/files/${file.id}/download`,
    missing,
    uploadedAt: toTaipeiIsoString(file.uploadedAt),
  }
}

/** Applicant-owned records that may point at a file (UploadController::canView). */
const APPLICANT_REFERENCES: { table: MySqlTable; applicationId: MySqlColumn; columns: MySqlColumn[] }[] = [
  {
    table: schema.applicationVenueLayouts,
    applicationId: schema.applicationVenueLayouts.applicationId,
    columns: [
      schema.applicationVenueLayouts.floorPlanFileId,
      schema.applicationVenueLayouts.elevationPlanFileId,
      schema.applicationVenueLayouts.entranceDisplayFileId,
      schema.applicationVenueLayouts.queuingPlanFileId,
    ],
  },
  {
    table: schema.applicationInsurances,
    applicationId: schema.applicationInsurances.applicationId,
    columns: [schema.applicationInsurances.policyFileId],
  },
  {
    table: schema.applicationActivityFlows,
    applicationId: schema.applicationActivityFlows.applicationId,
    columns: [schema.applicationActivityFlows.flowFileId],
  },
  {
    table: schema.applicationElectricities,
    applicationId: schema.applicationElectricities.applicationId,
    columns: [schema.applicationElectricities.electricianLicenseFileId],
  },
  {
    table: schema.applicationFireProtections,
    applicationId: schema.applicationFireProtections.applicationId,
    columns: [schema.applicationFireProtections.evacuationPlanFileId],
  },
  {
    table: schema.applicationOutdoors,
    applicationId: schema.applicationOutdoors.applicationId,
    columns: [
      schema.applicationOutdoors.outdoorDescriptionFileId,
      schema.applicationOutdoors.tentPermitScreenshotFileId,
      schema.applicationOutdoors.tentPermitDocumentFileId,
      schema.applicationOutdoors.structuralSafetyCertFileId,
    ],
  },
  {
    table: schema.venueOpsMeetings,
    applicationId: schema.venueOpsMeetings.applicationId,
    columns: [schema.venueOpsMeetings.operationsFileId],
  },
]

/**
 * Staff see every file; applicants see what they uploaded and what their own
 * applications refer to. Same rule as the Laravel backend.
 */
export async function canViewFile(user: SessionUser, file: StoredFile): Promise<boolean> {
  if (user.roles.includes('admin') || file.uploadedBy === user.id) return true
  if (!user.roles.includes('applicant')) return true

  const db = getDb()
  const applicationIds = (await db.select({ id: schema.applications.id }).from(schema.applications)
    .where(eq(schema.applications.applicantId, user.id))).map((row) => row.id)
  if (applicationIds.length === 0) return false

  for (const reference of APPLICANT_REFERENCES) {
    const [hit] = await db.select({ found: sql`1` }).from(reference.table)
      .where(and(
        inArray(reference.applicationId, applicationIds),
        or(...reference.columns.map((column) => eq(column, file.id))),
      ))
      .limit(1)
    if (hit) return true
  }

  const [hit] = await db.select({ found: sql`1` }).from(schema.applicationBasicInfos)
    .where(and(
      inArray(schema.applicationBasicInfos.applicationId, applicationIds),
      sql`JSON_CONTAINS(${schema.applicationBasicInfos.businessAttachmentFileIds}, ${JSON.stringify(file.id)})`,
    ))
    .limit(1)
  return Boolean(hit)
}

/** The file named by the route's fileId, if the signed-in user may see it; 404/403 otherwise. */
export async function requireViewableFile(event: H3Event): Promise<StoredFile> {
  const fileId = getRouterParam(event, 'fileId') ?? ''
  const [file] = FILE_ID_PATTERN.test(fileId)
    ? await getDb().select().from(schema.uploadedFiles).where(eq(schema.uploadedFiles.id, fileId)).limit(1)
    : []
  if (!file) {
    throw createError({ statusCode: 404, message: '檔案不存在' })
  }
  if (!await canViewFile(requireSessionUser(event), file)) {
    throw createError({ statusCode: 403, message: '無權存取此檔案' })
  }
  return file
}

/**
 * Types a browser may render in place on this origin. Anything that can carry
 * script (HTML, SVG, XML, ...) is deliberately absent and is sent as a download.
 */
const INLINE_SAFE_TYPES: ReadonlySet<string> = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
])

export function contentDisposition(filename: string, disposition: Disposition) {
  const fallback = filename.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, "'")
  return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`
}

/**
 * The stored MIME type is metadata, not a guarantee about the bytes, so it only
 * decides how the file is delivered when it is a type this system accepts.
 */
export function resolveDelivery(requested: Disposition, storedType: string | undefined) {
  if (!storedType || !ALLOWED_UPLOAD_MIME_TYPES.has(storedType)) {
    return { disposition: 'attachment' as const, contentType: 'application/octet-stream' }
  }

  return {
    disposition: requested === 'inline' && INLINE_SAFE_TYPES.has(storedType) ? requested : 'attachment' as const,
    contentType: storedType,
  }
}

export async function streamStoredFile(event: H3Event, requested: Disposition) {
  const file = await requireViewableFile(event)
  if (file.purgedAt) {
    throw createError({ statusCode: 404, message: '檔案已無法取得' })
  }

  let body: Readable
  let length: number | undefined
  try {
    const download = await getContainer(CONTAINERS.attachments).getBlobClient(file.path).download()
    body = download.readableStreamBody as Readable
    length = download.contentLength
  } catch (error: any) {
    if (error?.statusCode === 404) {
      // The row says the bytes exist; record the mismatch for the retention job to settle.
      console.warn(`[files] ${file.id}: blob ${file.path} not found`)
      throw createError({ statusCode: 404, message: '檔案已無法取得' })
    }
    console.error(`[files] ${file.id}: blob read failed`, error?.message ?? error)
    throw createError({ statusCode: 502, message: '讀取檔案失敗' })
  }

  const { disposition, contentType } = resolveDelivery(requested, file.mimeType.split(';')[0]?.trim().toLowerCase())

  setHeader(event, 'Content-Type', contentType)
  setHeader(event, 'Content-Disposition', contentDisposition(file.filename, disposition))
  if (length !== undefined) setHeader(event, 'Content-Length', length)
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')

  if (disposition === 'inline') {
    // Shown in place by the page app (PDF preview iframe, <img>): same-origin
    // framing only, instead of the API's DENY.
    setHeader(event, 'X-Frame-Options', 'SAMEORIGIN')
  }
  if (contentType === 'application/pdf' && disposition === 'inline') {
    // Browser PDF viewers refuse to load inside a sandboxed or locked-down
    // document, so an inline PDF is the one response sent without a CSP.
    removeResponseHeader(event, 'Content-Security-Policy')
  } else {
    // Stored files are data: never let one run script or load anything here.
    setHeader(event, 'Content-Security-Policy', "default-src 'none'; sandbox; frame-ancestors 'self'")
  }

  // Stop reading from Blob if the browser goes away mid-download.
  event.node.res.once('close', () => body.destroy())
  return sendStream(event, body)
}
