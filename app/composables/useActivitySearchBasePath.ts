import { ACTIVITY_SEARCH_PATHS, getActivitySearchBasePath } from '~~/shared/constants/activity-search'

export function useActivitySearchBasePath() {
  const route = useRoute()
  return computed(() => getActivitySearchBasePath(route.path) ?? ACTIVITY_SEARCH_PATHS.venueOps)
}
