import type { Role } from '~~/shared/types'

/**
 * Named route middleware for role-based access control.
 *
 * Usage in page component:
 * ```ts
 * definePageMeta({
 *   middleware: 'role',
 *   meta: { allowedRoles: ['admin', 'venue_ops'] }
 * })
 * ```
 */
export default defineNuxtRouteMiddleware((to) => {
  const allowedRoles = (to.meta.allowedRoles ?? []) as Role[]

  if (allowedRoles.length === 0) {
    return
  }

  const authStore = useAuthStore()
  const userRole = authStore.role

  if (!userRole || !allowedRoles.includes(userRole)) {
    throw createError({
      statusCode: 403,
      statusMessage: '您沒有權限存取此頁面',
    })
  }
})
