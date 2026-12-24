import { toTaipeiTimestamp } from '~~/shared/utils/date'
import {
  defineEventHandler,
  getRequestURL,
  getRequestIP,
  getRequestHeader,
} from 'h3'
import { getVmsSession, readClaimedUserId } from '../utils/session'

/**
 * Audit logging middleware.
 * Logs every API request with timestamp, userId, method, path, IP and userAgent.
 *
 * Nitro runs middleware in file-name order, hence the numeric prefixes. This
 * one must stay ahead of the auth middleware: a request that auth rejects never
 * reaches a later middleware, and rejected requests belong in the log too. For
 * the same reason the user id is read from the session cookie here instead of
 * relying on anything auth puts on the event.
 *
 * `user` is the id the session token claims. The entry is written before the
 * backend has verified that token, so it identifies who the request says it is.
 */
export default defineEventHandler((event) => {
  const url = getRequestURL(event)
  const pathname = url.pathname

  // Only log API requests
  if (!pathname.startsWith('/api/')) {
    return
  }

  const timestamp = toTaipeiTimestamp()
  const method = event.method
  const token = getVmsSession(event)
  const userId = (token ? readClaimedUserId(token) : undefined) ?? 'anonymous'
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
  const userAgent = getRequestHeader(event, 'user-agent') ?? 'unknown'
  const query = url.search || ''

  console.log(
    `[audit] ${timestamp} | user=${userId} | ${method} ${pathname}${query} | ip=${ip} | ua=${userAgent}`,
  )
})
