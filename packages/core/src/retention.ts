import type { caseClosures } from './db/schema.ts'

/**
 * How long uploaded files are kept: those of a closed case from the day it was
 * closed, photos in handover notes from the day the group was created, and
 * uploads nothing refers to from the day that was noticed. The API shows these
 * deadlines and the scheduler deletes by them.
 */
export const RETENTION_MONTHS = 24

/** General audit log entries are deleted after this long. */
export const AUDIT_LOG_MONTHS = 6

/** audit_logs actions starting with this are the history shown with a case, and are never deleted. */
export const CASE_HISTORY_PREFIX = 'case-closure.'

const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000

/** Adds calendar months in Taipei time, staying in the target month (31 January + 1 month = 28/29 February). */
export function addMonths(date: Date, months: number): Date {
  const local = new Date(date.getTime() + TAIPEI_OFFSET_MS)
  const target = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  return new Date(Date.UTC(
    target.getUTCFullYear(), target.getUTCMonth(), Math.min(local.getUTCDate(), lastDay),
    local.getUTCHours(), local.getUTCMinutes(), local.getUTCSeconds(), local.getUTCMilliseconds(),
  ) - TAIPEI_OFFSET_MS)
}

/** When the retention period starting at `from` ends; null when there is no start. */
export function retentionEnd(from: Date | null | undefined): Date | null {
  return from ? addMonths(from, RETENTION_MONTHS) : null
}

/** Whether the retention period starting at `from` is over. */
export function retentionEnded(from: Date | null | undefined, now = new Date()): boolean {
  const end = retentionEnd(from)
  return end !== null && end <= now
}

type CaseClosure = Pick<typeof caseClosures.$inferSelect, 'status' | 'statusOverriddenAt' | 'updatedAt' | 'attachmentsPurgedAt'>

/** When the case was closed; null while it is open. Closures from before the status existed use updated_at. */
export function closedAt(closure: CaseClosure | null | undefined): Date | null {
  if (closure?.status !== 'completed') return null
  return closure.statusOverriddenAt ?? closure.updatedAt
}

/** When the closed case's attachments were deleted. A purge from before it was reopened and closed again does not count. */
export function attachmentsPurgedAt(closure: CaseClosure | null | undefined): Date | null {
  const closed = closedAt(closure)
  const purged = closure?.attachmentsPurgedAt
  return closed && purged && purged >= closed ? purged : null
}
