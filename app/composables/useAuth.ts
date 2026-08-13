import type { User } from '~~/shared/types'
import { ROLE_HOME_ROUTES } from '~~/shared/constants/roles'

export function useAuth() {
  const authStore = useAuthStore()
  const router = useRouter()

  const user = computed(() => authStore.user)
  const isAuthenticated = computed(() => authStore.isAuthenticated)
  const role = computed(() => authStore.role)

  async function login(account: string, password: string) {
    const data = await $fetch<{ user: User; token?: string }>('/api/auth/login', {
      method: 'POST',
      body: { account, password },
    })

    if (!data?.user) {
      throw createError({ statusCode: 401, message: '登入失敗' })
    }

    authStore.setUser(data.user)
    authStore.setActivityClosed(false)
    if (data.token) authStore.setToken(data.token)

    const homeRoute = ROLE_HOME_ROUTES[data.user.role] ?? '/admin'
    await navigateTo(homeRoute)
  }

  async function logout() {
    try {
      await $fetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // Proceed with client-side cleanup even if server call fails
    } finally {
      authStore.clear()
      await router.push('/login')
    }
  }

  async function refreshSession(): Promise<boolean> {
    try {
      const data = await $fetch<{ user: User }>('/api/auth/session')
      if (data?.user) {
        authStore.setUser(data.user)
        authStore.setActivityClosed(false)
        return true
      }

      authStore.clear()
      return false
    } catch (error: any) {
      const code = error?.data?.data?.code ?? error?.data?.code
      if (code === 'ACTIVITY_CLOSED') {
        authStore.clear()
        authStore.setActivityClosed(true)
        return false
      }

      authStore.clear()
      return false
    }
  }

  return {
    user,
    isAuthenticated,
    role,
    login,
    logout,
    refreshSession,
  }
}
