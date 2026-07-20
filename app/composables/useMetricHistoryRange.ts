import dayjs from 'dayjs'

export type MetricHistoryRange = 'year' | 'halfYear' | 'threeMonths' | 'month' | 'sevenDays'

export const metricHistoryRangeOptions: Array<{ label: string, value: MetricHistoryRange }> = [
  { label: '近一年', value: 'year' },
  { label: '近半年', value: 'halfYear' },
  { label: '近 3 個月', value: 'threeMonths' },
  { label: '近一個月', value: 'month' },
  { label: '近 7 天', value: 'sevenDays' },
]

function taipeiToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' })
}

export function useMetricHistoryRange(defaultRange: MetricHistoryRange = 'month') {
  const selectedRange = ref<MetricHistoryRange>(defaultRange)
  const today = ref(taipeiToday())

  const rangeQuery = computed(() => {
    const end = dayjs(today.value)
    const startByRange: Record<MetricHistoryRange, dayjs.Dayjs> = {
      year: end.subtract(1, 'year').add(1, 'day'),
      halfYear: end.subtract(6, 'month').add(1, 'day'),
      threeMonths: end.subtract(3, 'month').add(1, 'day'),
      month: end.subtract(1, 'month').add(1, 'day'),
      sevenDays: end.subtract(6, 'day'),
    }

    return {
      startDate: startByRange[selectedRange.value].format('YYYY-MM-DD'),
      endDate: end.format('YYYY-MM-DD'),
    }
  })

  return {
    metricHistoryRangeOptions,
    rangeQuery,
    selectedRange,
    today,
  }
}
