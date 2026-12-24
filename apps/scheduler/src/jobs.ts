import { backupDatabase } from './jobs/backup-database.ts'
import { deleteStrayBlobs } from './jobs/delete-stray-blobs.ts'
import { purgeAttachments } from './jobs/purge-attachments.ts'
import { purgeAuditLogs } from './jobs/purge-audit-logs.ts'
import { purgeExpiredSessions } from './jobs/purge-expired-sessions.ts'

export interface Job {
  name: string
  /** Cron pattern, evaluated in Asia/Taipei. */
  schedule: string
  run: () => Promise<void>
}

export const jobs: Job[] = [
  backupDatabase,
  purgeAttachments,
  deleteStrayBlobs,
  purgeAuditLogs,
  purgeExpiredSessions,
]
