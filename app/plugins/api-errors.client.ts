import { handleCaseClosureLockedError } from '~/utils/apiError'

export default defineNuxtPlugin(() => {
  const originalFetch = globalThis.$fetch
  if (!originalFetch) return

  const guardedFetch = originalFetch.create({
    onResponseError({ response }) {
      handleCaseClosureLockedError({ response })
    },
  })

  globalThis.$fetch = guardedFetch
})
