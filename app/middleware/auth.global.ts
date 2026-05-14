export default defineNuxtRouteMiddleware(async (to) => {
  // Skip auth check for the login page
  if (to.path === '/login' || to.path.startsWith('/login')) {
    return
  }

  const authStore = useAuthStore()

  // Already authenticated
  if (authStore.isAuthenticated) {
    return
  }

  // Attempt to restore session
  try {
    const { refreshSession } = useAuth()
    await refreshSession()
  } catch {
    // Session restore failed
  }

  // If still not authenticated, redirect to login
  if (!authStore.isAuthenticated) {
    return navigateTo('/login', { replace: true })
  }
})
