export default defineNuxtRouteMiddleware(async (to) => {
  // Skip auth check for the login page
  if (to.path === '/login' || to.path.startsWith('/login')) {
    return
  }

  const authStore = useAuthStore()

  const isApplyRoute = to.path === '/apply' || to.path.startsWith('/apply/')

  // Applicant pages always revalidate the server-side session. A case can be
  // closed while the applicant still has a valid JWT in this browser.
  if (isApplyRoute || !authStore.isAuthenticated || authStore.role !== 'applicant') {
    const { refreshSession } = useAuth()
    await refreshSession()
  }

  if (authStore.activityClosed) return

  // If still not authenticated, redirect to login
  if (!authStore.isAuthenticated) {
    return navigateTo('/login', { replace: true })
  }
})
