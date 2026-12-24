import { createError, defineEventHandler } from 'h3'
import { getVmsSession, readClaimedUserId } from '../utils/session'
import { isCanonicalRequestPath } from '#shared/http/requestGuards'

/**
 * Runs after the audit middleware (see the note there on file-name order).
 */
export default defineEventHandler((event) => {
  // Routes are matched against the raw request path, so every check below has
  // to read that same string. A path that a URL parser would rewrite (dot
  // segments, encoded separators, backslashes) is refused before routing.
  const path = (event.path || '/').split('?')[0] || '/'
  if (!isCanonicalRequestPath(path)) {
    throw createError({
      statusCode: 400,
      message: 'Bad request path.',
    })
  }

  if (!path.startsWith('/api/')) {
    return
  }

  const publicPaths = ['/api/auth/login']
  if (publicPaths.includes(path)) {
    return
  }

  const token = getVmsSession(event)
  if (!token) {
    throw createError({
      statusCode: 401,
      message: 'Unauthorized.',
    })
  }

  // Unverified; used only for the X-User-Id tracing header (see session.ts).
  event.context.claimedUserId = readClaimedUserId(token)
})
