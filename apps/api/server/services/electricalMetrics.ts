import type { H3Event } from 'h3'
import { getRequestHeader, setResponseStatus } from 'h3'
import type { MySqlColumn, MySqlTable } from 'drizzle-orm/mysql-core'
import { schema } from '@vms/core'
import { transaction } from '../utils/db'
import { clientIp, requireSessionUser } from '../utils/session'
import { toDateOnly } from '../utils/taipeiTime'
import { saveForDate } from './datedRecords'

/** Saves a day's reading and keeps who entered what in the history. */
export async function saveMetric(
  event: H3Event,
  table: MySqlTable & { id: MySqlColumn; date: MySqlColumn },
  metricType: 'pond' | 'power_usage',
  inputDate: string,
  values: Record<string, unknown>,
) {
  const user = requireSessionUser(event)
  const date = toDateOnly(inputDate)!
  const saved = await transaction(async (tx) => {
    const record = await saveForDate(table, date, values, tx)
    const now = new Date()
    await tx.insert(schema.electricalMetricHistories).values({
      metricType,
      recordId: record.id,
      recordDate: date,
      operation: record.created ? 'created' : 'updated',
      values: { date, ...values },
      filledBy: user.id,
      filledByName: user.name,
      filledByEmail: user.email,
      ipAddress: clientIp(event)?.slice(0, 45),
      userAgent: (getRequestHeader(event, 'user-agent') ?? '').slice(0, 255),
      createdAt: now,
      updatedAt: now,
    })
    return record
  })
  setResponseStatus(event, saved.created ? 201 : 200)
  return { id: String(saved.id), success: true }
}
