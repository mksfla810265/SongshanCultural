import { and, inArray, isNull } from 'drizzle-orm'
import { ATTACHMENT_LOCK, fileIdsByCase, getDb, handoverFileIds, schema } from '@vms/core'
import type { Db } from '../utils/db'
import { validationError } from '../utils/errors'
import { isRecord } from '../utils/input'
import { withLock } from '../utils/lock'
import { FILE_ID_PATTERN } from '../utils/storedFile'
import { isoOrNull } from '../utils/taipeiTime'
import { list } from '../utils/values'
import { exists, type CustomRule, type RuleSet } from '../utils/validation'
import type { SectionKey, Sections } from './applicationForm'

/** Uploaded files referred to by cases: which ones, whether they still exist, and how they are shown. */

export type UploadedFile = typeof schema.uploadedFiles.$inferSelect

export async function filesById(ids: readonly (string | null | undefined)[], db: Db = getDb()): Promise<Map<string, UploadedFile>> {
  const wanted = [...new Set(ids.filter((id): id is string => typeof id === 'string' && id !== ''))]
  if (wanted.length === 0) return new Map()
  const rows = await db.select().from(schema.uploadedFiles).where(inArray(schema.uploadedFiles.id, wanted))
  return new Map(rows.map((row) => [row.id, row]))
}

export function uploadedFilePayload(file: UploadedFile | null | undefined) {
  if (!file) return null
  return {
    id: file.id,
    fileId: file.id,
    name: file.filename,
    filename: file.filename,
    size: Number(file.size),
    mimeType: file.mimeType,
    uploadedAt: isoOrNull(file.uploadedAt),
    missing: file.purgedAt !== null,
  }
}

/** The ids whose file is gone, in the order given. */
export function missingFileIds(ids: readonly string[], files: ReadonlyMap<string, UploadedFile>): string[] {
  return ids.filter((id) => files.get(id)?.purgedAt !== null)
}

/** Validation rule: the value is the id of an uploaded file. */
export function uploadedFile(db: Db): CustomRule {
  return exists(async (id) => (await filesById([String(id)], db)).size > 0)
}

/** The rules for a list of photo ids. */
export function photoRules(field: string, max: number, db: Db): RuleSet {
  return {
    [field]: `nullable|array|max:${max}`,
    [`${field}.*`]: ['string', 'distinct', uploadedFile(db)],
  }
}

/** 422 unless every file is an image. */
export async function requireImages(ids: readonly string[], message: string, db: Db) {
  const files = await filesById(ids, db)
  if ([...files.values()].some((file) => !file.mimeType.startsWith('image/'))) {
    throw validationError({ photoFileIds: [message] })
  }
}

const FILE_FIELD = /(FileIds?|_file_ids?)$/
const FILE_KEYS = new Set(['fileId', 'file_id', 'attachments'])

/** Every file id in a request body, however deep. */
export function fileIdsIn(value: unknown): string[] {
  const ids = new Set<string>()
  const visit = (item: unknown) => {
    if (Array.isArray(item)) return item.forEach(visit)
    if (!isRecord(item)) return
    for (const [key, field] of Object.entries(item)) {
      if (FILE_FIELD.test(key) || FILE_KEYS.has(key)) {
        for (const id of Array.isArray(field) ? field : [field]) {
          if (typeof id === 'string' && id !== '') ids.add(id)
        }
      } else {
        visit(field)
      }
    }
  }
  visit(value)
  return [...ids]
}

/** Every file id a case refers to: form sections, meetings, anomalies with their comments, safety photos. */
export async function caseFileIds(applicationId: number, db: Db = getDb()): Promise<string[]> {
  return [...((await fileIdsByCase(db, applicationId)).get(applicationId) ?? [])]
}

/** Every file id something other than the given case refers to. */
export async function fileIdsOutsideCase(applicationId: number, db: Db): Promise<Set<string>> {
  const cases = await fileIdsByCase(db)
  cases.delete(applicationId)
  const handovers = await handoverFileIds(db)
  return new Set([...[...cases.values()].flatMap((ids) => [...ids]), ...handovers.flatMap((item) => item.fileIds)])
}

/** Held while references to files are checked and saved, so the cleanup jobs cannot delete a file in between. */
export function withAttachmentLock<T>(task: () => Promise<T>): Promise<T> {
  return withLock(ATTACHMENT_LOCK, '附件清理作業正在執行，請稍後再儲存。', task)
}

/**
 * Runs a write whose input may refer to uploaded files. A file that is gone
 * may stay where it already was (the record outlives the file), but may not
 * be attached anew.
 */
export async function withAttachments<T>(
  input: unknown,
  existingFileIds: () => Promise<string[]>,
  task: () => Promise<T>,
): Promise<T> {
  const ids = fileIdsIn(input).filter((id) => FILE_ID_PATTERN.test(id))
  if (ids.length === 0) return task()

  return withAttachmentLock(async () => {
    const available = new Set((await getDb().select({ id: schema.uploadedFiles.id }).from(schema.uploadedFiles)
      .where(and(inArray(schema.uploadedFiles.id, ids), isNull(schema.uploadedFiles.purgedAt)))).map((row) => row.id))
    const missing = ids.filter((id) => !available.has(id))
    if (missing.length > 0) {
      const existing = new Set(await existingFileIds())
      if (missing.some((id) => !existing.has(id))) {
        throw validationError({ attachments: ['附件已清除或不存在，請重新上傳。'] })
      }
    }
    return task()
  })
}

const FORM_ATTACHMENTS: { section: SectionKey; field: string; title: string; label: string }[] = [
  { section: 'basicInfo', field: 'businessAttachmentFileIds', title: '基本資料', label: '業務附件' },
  { section: 'venueLayout', field: 'floorPlanFileId', title: '場地配置', label: '平面圖' },
  { section: 'venueLayout', field: 'elevationPlanFileId', title: '場地配置', label: '立面圖、示意圖或其他說明' },
  { section: 'venueLayout', field: 'entranceDisplayFileId', title: '場地配置', label: '設計圖說' },
  { section: 'venueLayout', field: 'queuingPlanFileId', title: '場地配置', label: '排隊動線規劃圖' },
  { section: 'insurance', field: 'policyFileId', title: '保險資料', label: '保險單正本電子檔' },
  { section: 'activityFlow', field: 'flowFileId', title: '活動流程', label: '活動流程與搬運流程文件' },
  { section: 'electricity', field: 'electricianLicenseFileId', title: '用電需求', label: '電氣技師證照' },
  { section: 'fireProtection', field: 'evacuationPlanFileId', title: '消防防護', label: '避難動線圖' },
  { section: 'outdoor', field: 'outdoorDescriptionFileId', title: '戶外使用', label: '戶外裝置意象說明' },
  { section: 'outdoor', field: 'tentPermitScreenshotFileId', title: '戶外使用', label: '臨時展演場所申請截圖' },
  { section: 'outdoor', field: 'tentPermitDocumentFileId', title: '戶外使用', label: '臨時展演場所許可文件' },
  { section: 'outdoor', field: 'structuralSafetyCertFileId', title: '戶外使用', label: '結構安全證明文件' },
]

/** The files attached to the application form, with where each one belongs. */
function formAttachmentItems(sections: Sections) {
  return FORM_ATTACHMENTS.flatMap(({ section, field, title, label }) => {
    const value = (sections[section] as Record<string, unknown> | null)?.[field]
    return (Array.isArray(value) ? list(value) : [value])
      .filter((id): id is string => typeof id === 'string' && id !== '')
      .map((id) => ({ id, fileId: id, section: title, label }))
  })
}

export function formAttachmentIds(sections: Sections): string[] {
  return formAttachmentItems(sections).map((item) => item.id)
}

export function formAttachmentsPayload(
  sections: Sections,
  files: ReadonlyMap<string, UploadedFile>,
  { withUploadTime = false } = {},
) {
  return formAttachmentItems(sections).map((item) => {
    const file = files.get(item.id)
    return {
      ...item,
      name: file?.filename ?? item.id,
      filename: file?.filename ?? null,
      size: file ? Number(file.size) : withUploadTime ? 0 : null,
      mimeType: file?.mimeType ?? null,
      ...(withUploadTime ? { uploadedAt: isoOrNull(file?.uploadedAt) } : {}),
      missing: !file || file.purgedAt !== null,
    }
  })
}
