import dayjs from 'dayjs'
import type { MaybeRefOrGetter } from 'vue'

interface ActivityDateRange {
  startDate: string
  endDate: string
}

interface DateBoundActivity {
  moveInStartDate?: string | null
  moveOutEndDate?: string | null
}

export function useActivityDateCounts<T extends DateBoundActivity>(
  key: string,
  endpoint: MaybeRefOrGetter<string>,
  initialDate: string,
) {
  const initial = dayjs(initialDate)
  const initialStart = initial.subtract((initial.day() + 6) % 7, 'day')
  const visibleDateRange = ref<ActivityDateRange>({
    startDate: initialStart.format('YYYY-MM-DD'),
    endDate: initialStart.add(6, 'day').format('YYYY-MM-DD'),
  })

  const { data: rangeActivities } = useAsyncData<T[]>(
    computed(() => `${key}:${toValue(endpoint)}`),
    () => $fetch<T[]>(toValue(endpoint), { query: visibleDateRange.value }),
    {
      watch: [visibleDateRange],
      default: () => [],
    },
  )

  const activityCounts = computed<Record<string, number>>(() => {
    const counts: Record<string, number> = {}
    const rangeStart = dayjs(visibleDateRange.value.startDate)
    const rangeEnd = dayjs(visibleDateRange.value.endDate)

    for (let date = rangeStart; !date.isAfter(rangeEnd, 'day'); date = date.add(1, 'day')) {
      counts[date.format('YYYY-MM-DD')] = 0
    }

    for (const activity of rangeActivities.value) {
      if (!activity.moveInStartDate || !activity.moveOutEndDate) continue

      const activityStart = dayjs(activity.moveInStartDate)
      const activityEnd = dayjs(activity.moveOutEndDate)
      if (!activityStart.isValid() || !activityEnd.isValid()) continue
      if (activityStart.isAfter(rangeEnd, 'day') || activityEnd.isBefore(rangeStart, 'day')) continue

      const start = activityStart.isBefore(rangeStart, 'day') ? rangeStart : activityStart
      const end = activityEnd.isAfter(rangeEnd, 'day') ? rangeEnd : activityEnd

      for (let date = start; !date.isAfter(end, 'day'); date = date.add(1, 'day')) {
        const dateText = date.format('YYYY-MM-DD')
        counts[dateText] = (counts[dateText] || 0) + 1
      }
    }

    return counts
  })

  function setVisibleDateRange(range: ActivityDateRange) {
    if (
      range.startDate === visibleDateRange.value.startDate
      && range.endDate === visibleDateRange.value.endDate
    ) return

    visibleDateRange.value = range
  }

  return {
    activityCounts,
    setVisibleDateRange,
  }
}
