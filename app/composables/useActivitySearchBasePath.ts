import { ACTIVITY_SEARCH_PATHS, getActivitySearchBasePath } from '~~/shared/constants/activity-search'

export function useActivitySearchBasePath() {
  const route = useRoute()
  return computed(() => getActivitySearchBasePath(route.path) ?? ACTIVITY_SEARCH_PATHS.venueOps)
}

export function useOperationsActivitySearch() {
  const basePath = useActivitySearchBasePath()
  return computed(() => basePath.value === ACTIVITY_SEARCH_PATHS.operations)
}

export function useActivitySearchReadOnly() {
  const basePath = useActivitySearchBasePath()
  const { can } = usePermission()

  return computed(() => (
    basePath.value === ACTIVITY_SEARCH_PATHS.operations || basePath.value === ACTIVITY_SEARCH_PATHS.business
  ) && !can('write', 'venue-ops'))
}
