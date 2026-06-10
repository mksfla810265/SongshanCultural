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
  const userRoles = authStore.roles

  if (userRoles.length === 0 || !userRoles.some((role) => allowedRoles.includes(role))) {
    throw createError({
      statusCode: 403,
      message: '您沒有權限存取此頁面',
    })
  }
})
