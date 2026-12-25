import { eq, inArray } from 'drizzle-orm'
import { loadSignatureImages, schema } from '@vms/core'
import type { Db, SignatureTx } from '../utils/db'
import { notFound, validationError, type ValidationErrors } from '../utils/errors'
import type { Input } from '../utils/input'
import { isoOrNull, parseTaipei } from '../utils/taipeiTime'
import { SIGNATURE_RULES, validate } from '../utils/validation'
import { isBlank, list, text } from '../utils/values'
import type { Application } from './applicationForm'
import { filesById, missingFileIds } from './attachments'
import {
  CHECKLIST_KEYS, checklistOf, failedKeys, inspectionNumber, inspectionRows, inspectionSignatures, inspectionType,
  latestInspections, NOT_APPLICABLE_KEYS, photoFileIds, QUANTITY_KEYS, signatureTimes, type ChecklistItem,
  type SafetyInspection,
} from './safetyInspections'
import { signatureTimesFor } from './signatureTimes'

/** Staff recording a safety inspection, and opening the latest one again to change it. */

const table = schema.venueOpsSafeties

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp'])

const refuse = (field: string, message: string) => validationError({ [field]: [message] })

async function inspectionPayloads(rows: readonly SafetyInspection[], db: Db) {
  await loadSignatureImages(db, 'safety', rows)
  const files = await filesById(rows.flatMap(photoFileIds), db)
  return rows.map((row) => ({
    id: String(row.id),
    inspectionType: inspectionType(row),
    inspectionNumber: inspectionNumber(row),
    photoFileIds: photoFileIds(row),
    missingPhotoFileIds: missingFileIds(photoFileIds(row), files),
    passed: row.passed,
    checklist: checklistOf(row),
    failureReasons: failedKeys(row),
    reinspectionTime: isoOrNull(row.reinspectionTime),
    otherNotes: row.otherNotes,
    signatures: inspectionSignatures(row),
    signatureSavedAt: signatureTimes(row),
    applicantSignature: row.applicantSignature,
    timestamp: isoOrNull(row.timestamp),
  }))
}

/** The initial inspection, then the reinspections in order. */
export async function inspectionsPayload(applicationId: number, db: Db) {
  return inspectionPayloads(latestInspections(await inspectionRows(applicationId, db)), db)
}

/** The items this inspection must cover: all of them at first, then what failed last time. */
function expectedItems(rows: readonly SafetyInspection[], type: string, number: number): readonly string[] {
  const isInitial = type === 'initial'
  if (isInitial ? number !== 0 : number < 1) throw refuse('inspectionType', '檢查次數不正確。')
  if (rows.some((row) => inspectionNumber(row) === number)) {
    throw refuse('inspectionType', `${isInitial ? '初檢' : '複檢'}已儲存。如需調整，請先使用修改功能開放編輯。`)
  }
  if (isInitial) return CHECKLIST_KEYS

  if (!rows.some((row) => inspectionType(row) === 'initial')) throw refuse('inspectionType', '請先完成初檢，再進行複檢。')
  const previous = rows.find((row) => inspectionNumber(row) === number - 1)
  if (!previous || rows.some((row) => inspectionNumber(row) >= number)) {
    throw refuse('inspectionType', '請依序完成前一次檢查，並重新載入最新紀錄。')
  }
  const failed = failedKeys(previous)
  if (failed.length === 0) throw refuse('inspectionType', '前次檢查沒有待改善項目，不需要進行複檢。')
  return failed
}

function readChecklist(checklist: Record<string, any>, expected: readonly string[]): Record<string, ChecklistItem> {
  const submitted = Object.keys(checklist)
  if (submitted.length !== expected.length || expected.some((key) => !submitted.includes(key))) {
    throw refuse('checklist', '檢查項目與目前階段不符，請重新載入頁面後再試。')
  }
  const errors: ValidationErrors = {}
  const items = Object.fromEntries(expected.map((key) => {
    const { status, quantity } = checklist[key]
    const note = text(checklist[key].note) || null
    if (status === 'notApplicable' && !NOT_APPLICABLE_KEYS.includes(key)) {
      errors[`checklist.${key}.status`] = ['此項目必須選擇符合或待改善。']
    }
    if (key === 'other') {
      if (status === 'passed') errors['checklist.other.status'] = ['其他項目請選擇無或待改善。']
      if (status === 'failed' && note === null) errors['checklist.other.note'] = ['其他項目選擇待改善時，必須填寫事項。']
    }
    const needsQuantity = QUANTITY_KEYS.includes(key)
    if (needsQuantity && isBlank(quantity)) errors[`checklist.${key}.quantity`] = ['請填寫確認數量。']
    return [key, { status, quantity: needsQuantity ? Number(quantity) : null, note }]
  }))
  if (Object.keys(errors).length > 0) throw validationError(errors)
  return items
}

export async function saveInspection(tx: SignatureTx, application: Application, input: Input) {
  const photos = await filesById(list(input.photoFileIds).filter((id): id is string => typeof id === 'string'), tx)
  const payload = await validate(input, {
    inspectionType: 'required|in:initial,reinspection',
    inspectionNumber: 'sometimes|integer|min:0',
    photoFileIds: 'sometimes|array|max:30',
    'photoFileIds.*': ['string', 'distinct', (id, fail) => {
      if (!IMAGE_TYPES.has(photos.get(id)?.mimeType ?? '')) fail('照片不存在或不是圖片檔。')
    }],
    checklist: 'required|array',
    'checklist.*': 'required|array',
    'checklist.*.status': 'required|in:passed,failed,notApplicable',
    'checklist.*.quantity': 'nullable|integer|min:0|max:9999',
    'checklist.*.note': 'nullable|string|max:1000',
    reinspectionAt: 'nullable|date',
    otherNotes: 'nullable|string|max:2000',
    signatures: 'required|array',
    'signatures.applicant': ['required', ...SIGNATURE_RULES],
    'signatures.venueOps': ['required', ...SIGNATURE_RULES],
  })
  const type = payload.inspectionType as string
  const number = Number(payload.inspectionNumber ?? (type === 'initial' ? 0 : 1))
  const expected = expectedItems(await inspectionRows(application.id, tx), type, number)
  const checklist = readChecklist(payload.checklist, expected)
  const failed = expected.filter((key) => checklist[key]!.status === 'failed')
  if (failed.length > 0 && isBlank(payload.reinspectionAt)) {
    throw refuse('reinspectionAt', '有待改善項目時，請安排下次複檢日期。')
  }

  const signatures = { applicant: payload.signatures.applicant, venueOps: payload.signatures.venueOps }
  const now = new Date()
  const values = {
    applicationId: application.id,
    passed: failed.length === 0,
    failureReasons: {
      version: 4,
      inspectionType: type,
      inspectionNumber: number,
      photoFileIds: payload.photoFileIds ?? [],
      failedKeys: failed,
      checklist,
      signatures,
      signatureSavedAt: await signatureTimesFor(input, signatures),
    },
    reinspectionTime: failed.length > 0 ? parseTaipei(payload.reinspectionAt) : null,
    otherNotes: text(payload.otherNotes) || null,
    applicantSignature: signatures.applicant,
    timestamp: now,
    createdAt: now,
    updatedAt: now,
  }
  await tx.signatureFiles.save('safety', application.id, values)
  const [result] = await tx.insert(table).values(values)
  const rows = await tx.select().from(table).where(eq(table.id, result.insertId))
  return (await inspectionPayloads(rows, tx))[0]!
}

/** Removes the latest inspection so that it can be done and signed again; earlier ones stay. */
export async function reopenInspection(tx: SignatureTx, application: Application, type: unknown, input: Input) {
  if (type !== 'initial' && type !== 'reinspection') throw refuse('inspectionType', '檢查階段不正確。')
  const payload = await validate(input, { inspectionNumber: 'sometimes|integer|min:0', recordId: 'sometimes|integer' })
  const number = type === 'initial' ? 0 : Number(payload.inspectionNumber ?? 1)
  if (type === 'reinspection' && number < 1) throw refuse('inspectionType', '複檢次數不正確。')

  const rows = await inspectionRows(application.id, tx)
  if (rows.some((row) => inspectionNumber(row) > number)) {
    throw refuse('inspectionType', '已有後續複檢紀錄，僅可修改最新一次檢查。')
  }
  const selected = rows.filter((row) => inspectionNumber(row) === number)
  if (selected.length === 0) throw notFound()
  if (payload.recordId !== undefined && Number(payload.recordId) !== selected[0]!.id) {
    throw refuse('inspectionType', '紀錄已更新，請重新載入。')
  }
  for (const row of selected) await tx.signatureFiles.remove('safety', row)
  await tx.delete(table).where(inArray(table.id, selected.map((row) => row.id)))
  return {
    message: `${type === 'initial' ? '初檢' : '複檢'}已開放修改，雙方簽名需重新簽署。`,
    inspectionType: type,
    inspectionNumber: number,
    deletedCount: selected.length,
  }
}
