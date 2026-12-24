import type { H3Event } from 'h3'
import { createError } from 'h3'
import type { Role } from '~~/shared/types'
import { sendToBackend, toBackendError } from './proxy'

/**
 * Roles of the current session as reported by the backend.
 *
 * The session token's own payload is not used: this layer cannot verify its
 * signature, so anything read from it is whatever the caller chose to send.
 */
async function resolveSessionRoles(event: H3Event): Promise<Role[]> {
  if (event.context.sessionRoles) {
    return event.context.sessionRoles as Role[]
  }

  const response = await sendToBackend(event, '/auth/session', { method: 'GET', query: {} })
  if (response.status >= 400) {
    throw toBackendError(response.status, response._data)
  }

  const data = (response._data ?? {}) as Record<string, any>
  const user = data.user ?? data
  const roles: Role[] = Array.isArray(user.roles) && user.roles.length
    ? user.roles
    : user.role
      ? [user.role]
      : []

  event.context.sessionRoles = roles
  return roles
}

export async function requireEventRoles(event: H3Event, allowedRoles: Role[]) {
  const userRoles = await resolveSessionRoles(event)

  if (userRoles.includes('admin') || userRoles.some((role) => allowedRoles.includes(role))) {
    return
  }

  throw createError({
    statusCode: 403,
    message: '您無權限執行此操作。',
  })
}
