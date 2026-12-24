import { lt, sql } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import type { Job } from '../jobs.ts'

/** Deletes login sessions past their expiry; the API already ignores them. */
export const purgeExpiredSessions: Job = {
  name: 'purge-expired-sessions',
  schedule: '30 4 * * *', // daily 04:30
  async run() {
    const [result] = await getDb().delete(schema.userSessions)
      .where(lt(schema.userSessions.expiresAt, sql`CURRENT_TIMESTAMP`))
    console.log(`[purge-expired-sessions] deleted ${result.affectedRows} session(s)`)
  },
}
