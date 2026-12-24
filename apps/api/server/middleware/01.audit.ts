import { toTaipeiTimestamp } from '#shared/utils/date'
import { defineEventHandler, getRequestHeader, getRequestURL } from 'h3'
import { clientIp, resolveSession } from '../utils/session'

/**
 * Request log: every API request with time, user, method, path, IP and user
 * agent. Writes to audit_logs are separate (plugins/audit-writes.ts).
 *
 * Nitro runs middleware in file-name order, hence the numeric prefixes. This
 * one must stay ahead of the auth middleware: a request that auth rejects never
 * reaches a later middleware, and rejected requests belong in the log too.
 * The session lookup done here is reused by auth.
 */
export default defineEventHandler(async (event) => {
  const url = getRequestURL(event)
  const pathname = url.pathname

  // Only log API requests
  if (!pathname.startsWith('/api/')) {
    return
  }

  let user = 'anonymous'
  try {
    const session = await resolveSession(event)
    if (session) user = String(session.user.id)
  } catch (error) {
    // The auth middleware reports the failure; the log line is still written.
    user = 'unknown'
    console.error('[audit] session lookup failed:', error)
  }

  const timestamp = toTaipeiTimestamp()
  const ip = clientIp(event) ?? 'unknown'
  const userAgent = getRequestHeader(event, 'user-agent') ?? 'unknown'

  console.log(
    `[audit] ${timestamp} | user=${user} | ${event.method} ${pathname}${url.search} | ip=${ip} | ua=${userAgent}`,
  )
})
