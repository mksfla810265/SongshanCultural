import type { User } from '~~/shared/types'
import { ROLE_HOME_ROUTES } from '~~/shared/constants/roles'

export function useAuth() {
  const authStore = useAuthStore()
  const router = useRouter()

  const user = computed(() => authStore.user)
  const isAuthenticated = computed(() => authStore.isAuthenticated)
  const role = computed(() => authStore.role)

  async function login(email: string, password: string) {
    const data = await $fetch<{ user: User; token?: string }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    })

    if (!data?.user) {
      throw createError({ statusCode: 401, statusMessage: '登入失敗' })
    }

    authStore.setUser(data.user)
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

  async function refreshSession() {
    try {
      const data = await $fetch<{ user: User }>('/api/auth/session')
      if (data?.user) authStore.setUser(data.user)
      else authStore.clear()
    } catch {
      authStore.clear()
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
