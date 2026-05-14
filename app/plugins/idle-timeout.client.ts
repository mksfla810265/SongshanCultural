export default defineNuxtPlugin(() => {
  const router = useRouter()
  const { startTimer, stopTimer } = useIdleTimeout()

  /** Check whether idle tracking should be active for the given path */
  function shouldTrack(path: string): boolean {
    return path.startsWith('/apply') || path.startsWith('/admin')
  }

  router.afterEach((to) => {
    if (shouldTrack(to.path)) {
      startTimer()
    } else {
      stopTimer()
    }
  })

  // Handle initial route
  const currentPath = router.currentRoute.value.path
  if (shouldTrack(currentPath)) {
    startTimer()
  }
})
