import { purgeExpiredSessions } from './jobs/purge-expired-sessions.ts'

export interface Job {
  name: string
  /** Cron pattern, evaluated in Asia/Taipei. */
  schedule: string
  run: () => Promise<void>
}

/**
 * Registered jobs. Step 4 of the migration moves the Laravel schedule
 * (VMS-API routes/console.php) here: database backup every 2 hours, audit log
 * purge daily, attachment purge (unscheduled in Laravel since files moved to
 * Blob), plus Blob reconciliation.
 */
export const jobs: Job[] = [
  purgeExpiredSessions,
]
