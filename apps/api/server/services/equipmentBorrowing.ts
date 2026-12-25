import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { loadSignatureImages, schema } from '@vms/core'
import type { Db, SignatureTx } from '../utils/db'
import { httpError } from '../utils/errors'
import { isRecord, type Input } from '../utils/input'
import { recordPayload, toColumnValues } from '../utils/rows'
import { isoOrNull } from '../utils/taipeiTime'
import { list, pick, text } from '../utils/values'
import type { Application } from './applicationForm'
import { bothSignatures, signatureTimesFor } from './signatureTimes'

/** Equipment lent to an activity: one sheet per case, listing each time something was borrowed or returned. */

export type BorrowSheet = typeof schema.activityEquipmentBorrowSheets.$inferSelect

const table = schema.activityEquipmentBorrowSheets

interface Item {
  name: string
  quantity: number
}

export async function borrowSheetOf(applicationId: number, db: Db): Promise<BorrowSheet | null> {
  const [row] = await db.select().from(table).where(eq(table.applicationId, applicationId))
  return row ?? null
}

function normalizeItems(value: unknown): Item[] {
  return list(value).filter(isRecord)
    .map((item) => ({ name: text(item.name), quantity: Math.trunc(Number(item.quantity)) || 0 }))
    .filter((item) => item.name !== '' && item.quantity > 0)
}

function normalizeOperation(value: unknown, index: number) {
  const operation = isRecord(value) ? value : {}
  return {
    id: text(operation.id) || randomUUID(),
    sequence: Math.trunc(Number(operation.sequence ?? index + 1)) || 0,
    action: operation.action === 'return' ? 'return' as const : 'borrow' as const,
    items: normalizeItems(operation.items),
    operatedAt: text(operation.operatedAt) || isoOrNull(new Date()),
    operatorId: operation.operatorId ?? null,
    operatorName: text(operation.operatorName) || '未記錄',
    operatorRole: operation.operatorRole ?? null,
    quantityConfirmed: operation.quantityConfirmed === true,
  }
}

type Operation = ReturnType<typeof normalizeOperation>

/** What has been borrowed and not returned yet. */
function outstandingItems(operations: readonly Operation[]): Item[] {
  const totals = new Map<string, number>()
  for (const { action, items } of operations) {
    for (const { name, quantity } of items) {
      totals.set(name, (totals.get(name) ?? 0) + (action === 'return' ? -quantity : quantity))
    }
  }
  for (const [name, quantity] of totals) {
    if (quantity < 0) throw httpError(422, `${name} 歸還數量不可大於借用數量。`)
  }
  return [...totals].filter(([, quantity]) => quantity > 0).map(([name, quantity]) => ({ name, quantity }))
}

async function sheetValues(input: Input, previous: unknown) {
  const sheet = input.equipmentBorrowSheet as Input
  const operations = list(sheet.operations).map(normalizeOperation)
  if (operations.some((operation) => operation.items.length === 0)) {
    throw httpError(422, '每次借用或歸還至少需要一項物品。')
  }
  const signatures = bothSignatures(sheet.signatures)
  const returnCompleted = Boolean(sheet.returnCompleted ?? input.returnCompleted)
  const returnCompletedAt = sheet.returnCompletedAt ?? input.returnCompletedAt ?? null
  const items = outstandingItems(operations)
  const allConfirmed = operations.length > 0 && operations.every((operation) => operation.quantityConfirmed)

  if (!allConfirmed && (signatures.applicant || signatures.venueOps)) {
    throw httpError(422, '每筆借用或歸還紀錄皆須先確認數量無誤，才能進行簽名。')
  }
  if (returnCompleted) {
    if (items.length > 0) throw httpError(422, '借用與歸還數量尚未相符，不能完成歸還。')
    if (!allConfirmed) throw httpError(422, '每筆借用或歸還紀錄皆須確認數量無誤，才能完成歸還。')
    if (!signatures.applicant || !signatures.venueOps) throw httpError(422, '完成歸還前須完成活動單位與場務單位簽名。')
  }
  return {
    equipmentBorrowSheet: {
      version: Math.trunc(Number(sheet.version ?? 1)) || 0,
      operations,
      signatures,
      signatureSavedAt: await signatureTimesFor(sheet, signatures, previous),
      returnCompleted,
      returnCompletedAt,
    },
    items,
    returnCompleted,
    returnCompletedAt,
  }
}

export async function saveBorrowSheet(tx: SignatureTx, application: Application, input: Input): Promise<BorrowSheet> {
  const existing = await borrowSheetOf(application.id, tx)
  const fields = pick(input, [
    'items', 'otherItems', 'trackLightCount', 'trackLightUnitPrice', 'trackLightTotal', 'applicantSignature',
    'returnCompleted', 'returnCompletedAt',
  ])
  if (fields.items === undefined && input.equipment !== undefined) fields.items = normalizeItems(input.equipment)
  if (isRecord(input.equipmentBorrowSheet)) {
    Object.assign(fields, await sheetValues(input, existing?.equipmentBorrowSheet))
  }

  const values = toColumnValues(table, fields)
  await tx.signatureFiles.save('equipment', application.id, values, existing)
  const now = new Date()
  await tx.insert(table).values({ ...values, applicationId: application.id, createdAt: now, updatedAt: now })
    .onDuplicateKeyUpdate({ set: { ...values, updatedAt: now } })
  const saved = (await borrowSheetOf(application.id, tx))!
  await loadSignatureImages(tx, 'equipment', [saved])
  return saved
}

export function borrowSheetPayload(row: BorrowSheet) {
  const sheet = isRecord(row.equipmentBorrowSheet) ? row.equipmentBorrowSheet : null
  return {
    ...recordPayload(table, row),
    equipmentBorrowSheet: sheet && {
      ...sheet,
      operations: list(sheet.operations).map(normalizeOperation),
      signatures: bothSignatures(sheet.signatures),
    },
  }
}
