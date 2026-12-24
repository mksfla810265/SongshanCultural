import { and, inArray, lt, notLike } from 'drizzle-orm'
import { addMonths, AUDIT_LOG_MONTHS, CASE_HISTORY_PREFIX, getDb, schema } from '@vms/core'
import type { Job } from '../jobs.ts'

const BATCH_SIZE = 5000

/** Deletes general audit log entries after 6 months. The closing history of cases is kept. */
export const purgeAuditLogs: Job = {
  name: 'purge-audit-logs',
  schedule: '10 4 * * *', // daily 04:10
  async run() {
    console.log(`[purge-audit-logs] deleted ${await purgeOldAuditLogs()} entries`)
  },
}

export async function purgeOldAuditLogs(now = new Date()): Promise<number> {
  const table = schema.auditLogs
  const cutoff = addMonths(now, -AUDIT_LOG_MONTHS)
  let deleted = 0
  for (;;) {
    // Found with a plain read and deleted by id: event_time has no index, so
    // deleting by it would lock the whole table while the API writes to it.
    const rows = await getDb().select({ id: table.id }).from(table)
      .where(and(lt(table.eventTime, cutoff), notLike(table.action, `${CASE_HISTORY_PREFIX}%`)))
      .limit(BATCH_SIZE)
    if (rows.length > 0) await getDb().delete(table).where(inArray(table.id, rows.map((row) => row.id)))
    deleted += rows.length
    if (rows.length < BATCH_SIZE) return deleted
  }
}
