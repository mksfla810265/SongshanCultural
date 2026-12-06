import { refDebounced } from '@vueuse/core'

export interface BusinessActivityFilters {
  keyword: string
  venueIds: string[]
  moveInStart: string
  moveInEnd: string
  activityStart: string
  activityEnd: string
  moveOutStart: string
  moveOutEnd: string
}

interface BusinessActivityPage<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export function useBusinessActivityUnits<T>(endpoint: string, filters: BusinessActivityFilters) {
  const page = ref(1)
  const searchKeyword = refDebounced(toRef(filters, 'keyword'), 250)
  const listFilters = computed(() => ({
    keyword: searchKeyword.value.trim() || undefined,
    venueIds: filters.venueIds.join(',') || undefined,
    moveInStart: filters.moveInStart || undefined,
    moveInEnd: filters.moveInEnd || undefined,
    activityStart: filters.activityStart || undefined,
    activityEnd: filters.activityEnd || undefined,
    moveOutStart: filters.moveOutStart || undefined,
    moveOutEnd: filters.moveOutEnd || undefined,
  }))
  watch(listFilters, () => { page.value = 1 }, { flush: 'sync' })

  const { data: result, status, error, refresh } = useFetch<BusinessActivityPage<T>>(endpoint, {
    key: endpoint,
    query: computed(() => ({ ...listFilters.value, page: page.value })),
  })
  const items = computed(() => result.value?.items ?? [])
  watch(result, (response) => {
    if (response && response.page !== page.value) page.value = response.page
  })

  return { page, items, result, status, error, refresh }
}
