import { defineEventHandler } from 'h3'
import { destroySession, resolveSession } from '../../utils/session'

/**
 * Ends the session. Public on purpose (see middleware/02.auth.ts): it always
 * clears the cookie, even for a session that has expired or a disabled account.
 */
export default defineEventHandler(async (event) => {
  const session = await resolveSession(event)
  // Audit the logout as the user it ended; there is nothing to record without one.
  if (session) event.context.auditUserId = session.user.id
  else event.context.skipAudit = true

  await destroySession(event)
  return { success: true }
})
