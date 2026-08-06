import { toValue, type MaybeRefOrGetter } from 'vue'
import { EDITABLE_FORM_STEP_KEYS } from '~~/shared/constants/form-steps'

interface ApplicationEditState {
  status?: string | null
  basicInfo?: {
    organizationName?: string | null
  } | null
  currentRevision?: number
  submittedAt?: string | null
  formReopenedAt?: string | null
  formLocked?: boolean
  canEdit?: boolean
  editableSections?: string[]
  sectionLocks?: Record<string, boolean>
  editableBlocks?: string[]
  blockLocks?: Record<string, boolean>
}

const editableSectionKeys = new Set<string>(EDITABLE_FORM_STEP_KEYS)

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

  function isSectionLocked(section?: string | null) {
    if (!section || !editableSectionKeys.has(section)) return false
    if (!data.value?.submittedAt) return false

    if (typeof data.value?.sectionLocks?.[section] === 'boolean') {
      return data.value.sectionLocks[section]
    }

    if (Array.isArray(data.value?.editableSections)) {
      return !data.value.editableSections.includes(section)
    }

    return formLocked.value
  }

  function canEditSection(section?: string | null) {
    return !isSectionLocked(section)
  }

  function isBlockLocked(block?: string | null) {
    if (!block || !data.value?.submittedAt) return false

    if (typeof data.value?.blockLocks?.[block] === 'boolean') {
      return data.value.blockLocks[block]
    }

    if (Array.isArray(data.value?.editableBlocks)) {
      return !data.value.editableBlocks.includes(block)
    }

    return isSectionLocked(block.split('.')[0])
  }

  function canEditBlock(block?: string | null) {
    return !isBlockLocked(block)
  }

  return {
    data,
    refresh,
    status,
    formLocked,
    canEdit,
    isSectionLocked,
    canEditSection,
    isBlockLocked,
    canEditBlock,
  }
}
