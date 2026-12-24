export function useIdleTimeout() {
  const config = useRuntimeConfig()
  const totalMs = config.public.idleTimeoutMs as number
  const warningMs = totalMs - 30_000 // Warning shows 30 seconds before timeout (4:30 for 5-min default)

  const isWarningVisible = ref(false)
  const remainingSeconds = ref(0)

  let idleTimer: ReturnType<typeof setTimeout> | null = null
  let countdownInterval: ReturnType<typeof setInterval> | null = null
  let lastActivity = Date.now()

  const TRACKED_EVENTS: (keyof DocumentEventMap)[] = [
    'mousemove',
    'mousedown',
    'keydown',
    'touchstart',
    'scroll',
  ]

  function onActivity() {
    lastActivity = Date.now()
    if (!isWarningVisible.value) {
      restartIdleTimer()
    }
  }

  function restartIdleTimer() {
    clearTimers()

    // Timer for showing warning
    idleTimer = setTimeout(() => {
      showWarning()
    }, warningMs)
  }

  function showWarning() {
    isWarningVisible.value = true
    remainingSeconds.value = Math.ceil((totalMs - warningMs) / 1000)

    countdownInterval = setInterval(() => {
      const elapsed = Date.now() - lastActivity
      const secondsLeft = Math.ceil((totalMs - elapsed) / 1000)

      if (secondsLeft <= 0) {
        performAutoSaveAndLogout()
      } else {
        remainingSeconds.value = secondsLeft
      }
    }, 1000)
  }

  async function performAutoSaveAndLogout() {
    clearTimers()
    isWarningVisible.value = false

    const { logout } = useAuth()
    await logout()
  }

  function clearTimers() {
    if (idleTimer) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
    if (countdownInterval) {
      clearInterval(countdownInterval)
      countdownInterval = null
    }
  }

  function resetTimer() {
    lastActivity = Date.now()
    isWarningVisible.value = false
    remainingSeconds.value = 0
    restartIdleTimer()
  }

  function startTimer() {
    TRACKED_EVENTS.forEach((event) => {
      document.addEventListener(event, onActivity, { passive: true })
    })
    lastActivity = Date.now()
    restartIdleTimer()
  }

  function stopTimer() {
    TRACKED_EVENTS.forEach((event) => {
      document.removeEventListener(event, onActivity)
    })
    clearTimers()
    isWarningVisible.value = false
  }

  return {
    isWarningVisible,
    remainingSeconds,
    resetTimer,
    startTimer,
    stopTimer,
  }
}
