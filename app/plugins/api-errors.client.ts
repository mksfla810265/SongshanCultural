import { handleCaseClosureLockedError } from '~/utils/apiError'

export default defineNuxtPlugin(() => {
  const authStore = useAuthStore()
  const originalFetch = globalThis.$fetch
  if (!originalFetch) return

  const guardedFetch = originalFetch.create({
    onResponseError({ response }) {
      const code = response._data?.data?.code ?? response._data?.code
      if (code === 'PASSWORD_CHANGE_REQUIRED' && authStore.user) {
        authStore.setUser({ ...authStore.user, mustChangePassword: true })
      }
      handleCaseClosureLockedError({ response })
    },
  })

  globalThis.$fetch = guardedFetch
})
