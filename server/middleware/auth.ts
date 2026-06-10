import { createError, defineEventHandler, getRequestURL } from 'h3'
import { getVmsSession } from '../utils/session'

/**
 * Server-side auth middleware.
 * Skips non-API routes and the login endpoint.
 * Attaches decoded user info to event.context.user.
 */
export default defineEventHandler(async (event) => {
  const url = getRequestURL(event)
  const pathname = url.pathname

  // Skip non-API routes
  if (!pathname.startsWith('/api/')) {
    return
  }

  // Skip auth endpoints that don't require a session
  const publicPaths = ['/api/auth/login']
  if (publicPaths.some((p) => pathname === p)) {
    return
  }

  // Read session token
  const token = getVmsSession(event)
  if (!token) {
    throw createError({
      statusCode: 401,
      message: '未登入或登入已過期',
    })
  }

  // Decode the JWT payload (without full verification — the backend is the
  // source of truth and will reject invalid tokens). This gives us user info
  // for logging / context within the Nitro layer.
  try {
    const payloadBase64 = token.split('.')[1]
    if (!payloadBase64) {
      throw new Error('Malformed token')
    }
    const payload = JSON.parse(
      Buffer.from(payloadBase64, 'base64url').toString('utf-8'),
    )

    event.context.user = {
      id: payload.sub ?? payload.userId ?? payload.id,
      email: payload.email,
      role: payload.role,
      roles: payload.roles ?? (payload.role ? [payload.role] : []),
      name: payload.name,
    }
  } catch {
    // If we can't decode, still let the request through — the backend will
    // validate the token and reject if invalid.
    event.context.user = { id: 'unknown' }
  }
})
