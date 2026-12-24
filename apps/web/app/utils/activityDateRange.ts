import { formatCalendarDateRange } from '#shared/utils/date'
import { getParkClosureDates } from '#shared/utils/park-closure'

export function parkClosureDateSuffix(start?: string | null, end?: string | null): string {
  const first = (start || end)?.trim().slice(0, 10)
  const last = (end || start)?.trim().slice(0, 10)
  if (!first || !last) return ''

  const dates = getParkClosureDates(first, last)
  return dates.length ? ` ( 不包含 ${dates.map(date => date.replaceAll('-', '/')).join('、')} )` : ''
}

export function formatActivityDateRange(start?: string | null, end?: string | null): string {
  return `${formatCalendarDateRange(start, end)}${parkClosureDateSuffix(start, end)}`
}
