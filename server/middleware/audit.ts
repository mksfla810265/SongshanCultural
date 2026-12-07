import { toTaipeiTimestamp } from '~~/shared/utils/date'
import {
  defineEventHandler,
  getRequestURL,
  getRequestIP,
  getRequestHeader,
} from 'h3'

/**
 * Audit logging middleware.
 * Logs every API request with timestamp, userId, method, path, IP and userAgent.
 * Runs after auth middleware (Nitro loads middleware files alphabetically,
 * so "audit" comes after "auth").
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
  const userId = event.context.user?.id ?? 'anonymous'
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
  const userAgent = getRequestHeader(event, 'user-agent') ?? 'unknown'
  const query = url.search || ''

  console.log(
    `[audit] ${timestamp} | user=${userId} | ${method} ${pathname}${query} | ip=${ip} | ua=${userAgent}`,
  )
})
