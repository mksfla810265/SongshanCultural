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
  /** Whether saving is allowed */
  enabled?: Ref<boolean> | boolean
}

export function useAutoSave<T>(options: UseAutoSaveOptions<T>) {
  const {
    data,
    saveFn,
    debounceMs = 2000,
    intervalMs = 60000,
    enabled = true,
  } = options

  const route = useRoute()
  const applicationId = computed(() => {
    const id = route.params.id
    return typeof id === 'string' && route.path.startsWith('/apply/') ? id : null
  })
  const editState = useApplicationEditState(applicationId)
  const notificationStore = useNotificationStore()
  const currentSection = computed(() => route.path.split('/').filter(Boolean).at(-1) ?? null)
  const canSave = computed(() =>
    (isRef(enabled) ? enabled.value : enabled)
    && (!applicationId.value || editState.status.value !== 'pending')
    && !editState.isSectionLocked(currentSection.value),
  )

  const isDirty = ref(false)
  const isSaving = ref(false)
  const lastSavedAt = ref<Date | null>(null)

  let revision = 0
  let disposed = false
  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  let periodicTimer: ReturnType<typeof setInterval> | null = null

  async function persist(trigger: 'automatic' | 'manual') {
    if (disposed || isSaving.value || !canSave.value) return

    const savedRevision = revision
    isSaving.value = true
    try {
      const value = isRef(data) ? data.value : (data as () => T)()
      await saveFn(value)
      isDirty.value = revision !== savedRevision
      lastSavedAt.value = new Date()
      notificationStore.add(
        'success',
        trigger === 'automatic' ? '系統已儲存' : '儲存完成',
        trigger === 'automatic' ? '表單內容已自動儲存。' : '表單內容已成功儲存。',
        3000,
      )
    } catch (error) {
      console.error('[useAutoSave] Save failed:', error)
    } finally {
      isSaving.value = false
      // A newer edit's debounce timer can expire while this request is saving.
      if (revision !== savedRevision && debounceTimer === null) scheduleDebouncedSave()
    }
  }

  async function saveNow() {
    if (debounceTimer) {
      clearTimeout(debounceTimer)
      debounceTimer = null
    }

    await persist('manual')
  }

  async function saveAutomatically() {
    if (!isDirty.value) return
    await persist('automatic')
  }

  function scheduleDebouncedSave() {
    if (disposed || !canSave.value) return

    if (debounceTimer) {
      clearTimeout(debounceTimer)
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null
      saveAutomatically()
    }, debounceMs)
  }

  // Watch for changes with deep comparison
  watch(data, () => {
    if (!canSave.value) return

    revision++
    isDirty.value = true
    scheduleDebouncedSave()
  }, { deep: true })

  // Periodic save if dirty
  periodicTimer = setInterval(() => {
    if (isDirty.value && !isSaving.value && canSave.value) {
      saveAutomatically()
    }
  }, intervalMs)

  // Cleanup on scope disposal
  onScopeDispose(() => {
    disposed = true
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
