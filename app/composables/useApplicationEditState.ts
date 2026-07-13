import { toValue, type MaybeRefOrGetter } from 'vue'

interface ApplicationEditState {
  submittedAt?: string | null
  formReopenedAt?: string | null
  formLocked?: boolean
  canEdit?: boolean
}

export function useApplicationEditState(applicationId: MaybeRefOrGetter<string | null | undefined>) {
  const id = computed(() => toValue(applicationId))

  const { data, refresh, status } = useFetch<ApplicationEditState>(
    computed(() => `/api/applications/${id.value || '0'}`),
    {
      key: computed(() => `application-edit-state-${id.value || 'none'}`),
      immediate: computed(() => Boolean(id.value)),
      default: () => ({
        formLocked: false,
        canEdit: true,
        submittedAt: null,
        formReopenedAt: null,
      }),
    },
  )

  const formLocked = computed(() => Boolean(data.value?.formLocked))
  const canEdit = computed(() => data.value?.canEdit !== false)

  return {
    data,
    refresh,
    status,
    formLocked,
    canEdit,
  }
}
