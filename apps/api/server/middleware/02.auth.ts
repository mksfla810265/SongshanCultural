import { createError, defineEventHandler } from 'h3'
import { and, eq } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { isCanonicalRequestPath } from '#shared/http/requestGuards'
import { refuseAccess } from '../utils/authUser'
import { resolveSession } from '../utils/session'

/** Requests that need no session. Logout clears whatever is there. */
const PUBLIC_PATHS = new Set(['/api/auth/login', '/api/auth/logout'])

/**
 * Runs after the audit middleware (see the note there on file-name order).
 * Every other /api request needs a live session whose user passes the
 * account rules (authUser.ts refuseAccess, Laravel's EnsureActiveUser).
 */
export default defineEventHandler(async (event) => {
  // Routes are matched against the raw request path, so every check below has
  // to read that same string. A path that a URL parser would rewrite (dot
  // segments, encoded separators, backslashes) is refused before routing.
  const path = (event.path || '/').split('?')[0] || '/'
  if (!isCanonicalRequestPath(path)) {
    throw createError({ statusCode: 400, message: 'Bad request path.' })
  }

  if (!path.startsWith('/api/') || PUBLIC_PATHS.has(path)) {
    return
  }

  const session = await resolveSession(event)
  if (!session) {
    throw createError({ statusCode: 401, message: '未登入' })
  }

  const { user } = session
  const activityClosed = user.roles.includes('applicant') && await hasClosedActivity(user.id)
  const refusal = refuseAccess(path, user, activityClosed)
  if (refusal) {
    throw createError({
      statusCode: refusal.status,
      message: refusal.message,
      data: { message: refusal.message, ...(refusal.code ? { code: refusal.code } : {}) },
    })
  }
})

async function hasClosedActivity(applicantId: number): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: schema.applications.id })
    .from(schema.applications)
    .where(and(eq(schema.applications.applicantId, applicantId), eq(schema.applications.status, 'closed')))
    .limit(1)
  return Boolean(row)
}
