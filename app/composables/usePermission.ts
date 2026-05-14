import type { Role } from '~~/shared/types'
import {
  PERMISSION_MAP,
  type PermissionAction,
  type Resource,
} from '~~/shared/constants/roles'

export function usePermission() {
  const authStore = useAuthStore()

  /**
   * Check whether the current user can perform an action on a resource.
   * Uses the permission map from shared/constants/roles.ts.
   */
  function can(action: PermissionAction, resource: Resource): boolean {
    const currentRole = authStore.role
    if (!currentRole) return false

    const key = `${resource}:${action}` as `${Resource}:${PermissionAction}`
    const allowedRoles = PERMISSION_MAP[key]
    return allowedRoles ? allowedRoles.includes(currentRole) : false
  }

  /**
   * Check whether the current user has a specific role.
   */
  function hasRole(role: Role): boolean {
    return authStore.role === role
  }

  return {
    can,
    hasRole,
  }
}
