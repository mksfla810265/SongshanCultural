import { defineEventHandler } from 'h3'
import { clearVmsSession, getVmsSession } from '../../utils/session'
import { proxyToBackend } from '../../utils/proxy'

export default defineEventHandler(async (event) => {
  // Optionally notify backend so it can invalidate the token server-side
  const token = getVmsSession(event)
  if (token) {
    try {
      await proxyToBackend(event, '/auth/logout', { method: 'POST' })
    } catch {
      // Backend notification is best-effort; don't block logout
    }
  }

  // Clear the session cookie
  clearVmsSession(event)

  return { success: true }
})
