import type { Ref, WatchSource } from 'vue'

export interface UseAutoSaveOptions<T> {
  /** Reactive data source to watch */
  data: Ref<T> | WatchSource<T>
  /** Function to persist the data */
  saveFn: (data: T) => Promise<void>
  /** Debounce delay in ms after last change (default: 2000) */
  debounceMs?: number
  /** Periodic save interval in ms if dirty (default: 60000) */
  intervalMs?: number
}

export function useAutoSave<T>(options: UseAutoSaveOptions<T>) {
  const {
    data,
    saveFn,
    debounceMs = 2000,
    intervalMs = 60000,
  } = options

  const isDirty = ref(false)
  const isSaving = ref(false)
  const lastSavedAt = ref<Date | null>(null)

  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  let periodicTimer: ReturnType<typeof setInterval> | null = null

  async function saveNow() {
    if (isSaving.value) return

    isSaving.value = true
    try {
      const value = isRef(data) ? data.value : (data as () => T)()
      await saveFn(value)
      isDirty.value = false
      lastSavedAt.value = new Date()
    } catch (error) {
      console.error('[useAutoSave] Save failed:', error)
    } finally {
      isSaving.value = false
    }
  }

  function scheduleDebouncedSave() {
    if (debounceTimer) {
      clearTimeout(debounceTimer)
    }
    debounceTimer = setTimeout(() => {
      saveNow()
    }, debounceMs)
  }

  // Watch for changes with deep comparison
  watch(data, () => {
    isDirty.value = true
    scheduleDebouncedSave()
  }, { deep: true })

  // Periodic save if dirty
  periodicTimer = setInterval(() => {
    if (isDirty.value && !isSaving.value) {
      saveNow()
    }
  }, intervalMs)

  // Cleanup on scope disposal
  onScopeDispose(() => {
    if (debounceTimer) clearTimeout(debounceTimer)
    if (periodicTimer) clearInterval(periodicTimer)
  })

  return {
    isDirty: readonly(isDirty),
    isSaving: readonly(isSaving),
    lastSavedAt: readonly(lastSavedAt),
    saveNow,
  }
}
