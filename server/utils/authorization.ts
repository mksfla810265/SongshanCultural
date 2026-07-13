import type { H3Event } from 'h3'
import { createError } from 'h3'
import type { Role } from '~~/shared/types'

export function requireEventRoles(event: H3Event, allowedRoles: Role[]) {
  const userRoles = (event.context.user?.roles?.length
    ? event.context.user.roles
    : event.context.user?.role
      ? [event.context.user.role]
      : []) as Role[]

  if (userRoles.includes('admin') || userRoles.some((role) => allowedRoles.includes(role))) {
    return
  }

  throw createError({
    statusCode: 403,
    message: '您無權限執行此操作。',
  })
}
