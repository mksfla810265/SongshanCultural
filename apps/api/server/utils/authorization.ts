import type { H3Event } from 'h3'
import { createError } from 'h3'
import type { Role } from '#shared/types'
import { hasAnyRole } from './authUser'
import { requireSessionUser } from './session'

/** RoleMiddleware: refuses the request unless the user has one of the roles (admin always passes). */
export function requireEventRoles(event: H3Event, allowedRoles: readonly (Role | string)[]) {
  if (hasAnyRole(requireSessionUser(event), allowedRoles)) return

  throw createError({
    statusCode: 403,
    message: '您無權限執行此操作。',
  })
}

/** Every department, for the pages all staff share. */
export const ALL_DEPARTMENTS = ['operations', 'venue_ops', 'security', 'electrical', 'business'] as const
