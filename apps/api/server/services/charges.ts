import { eq } from 'drizzle-orm'
import { schema } from '@vms/core'
import type { Tx } from '../utils/db'
import type { Input } from '../utils/input'
import { recordPayload } from '../utils/rows'
import { validate } from '../utils/validation'
import type { Application } from './applicationForm'

/** Garbage bags an activity buys or gives back. */

const UNIT_PRICE = 500

const table = schema.venueOpsCharges

export const chargePayload = (row: typeof table.$inferSelect) => recordPayload(table, row)

export async function addCharge(tx: Tx, application: Application, input: Input) {
  const payload = await validate(input, {
    action: 'required|in:purchase,return',
    quantity: 'required|integer|min:1|max:100000',
  }, {
    'action.in': '操作類型必須為購買或退回',
    'quantity.min': '數量必須大於 0',
  })
  const quantity = Number(payload.quantity)
  const now = new Date()
  const [result] = await tx.insert(table).values({
    applicationId: application.id,
    action: payload.action,
    quantity,
    unitPrice: UNIT_PRICE,
    total: quantity * UNIT_PRICE,
    timestamp: now,
    createdAt: now,
    updatedAt: now,
  })
  const [row] = await tx.select().from(table).where(eq(table.id, result.insertId))
  return chargePayload(row!)
}
