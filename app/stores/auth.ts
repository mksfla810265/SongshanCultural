import type { User, Role } from '~~/shared/types'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as User | null,
    token: null as string | null,
  }),

  getters: {
    isAuthenticated: (state): boolean => !!state.user,
    role: (state): Role | null => state.user?.role ?? null,
    roles: (state): Role[] => state.user?.roles?.length ? state.user.roles : (state.user?.role ? [state.user.role] : []),
    userId: (state): string | null => state.user?.id ?? null,
  },

  actions: {
    setUser(user: User | null) {
      this.user = user
    },

    setToken(token: string | null) {
      this.token = token
    },

    clear() {
      this.user = null
      this.token = null
    },
  },

  persist: {
    storage: piniaPluginPersistedstate.sessionStorage(),
  },
})
