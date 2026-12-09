/**
 * Convert a Western calendar year to ROC (民國) year.
 * ROC year = Western year - 1911
 */
export function toROCYear(year: number): number {
  return year - 1911
}

const taipeiTimestamp = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Taipei',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

export function toTaipeiTimestamp(date = new Date()): string {
  const milliseconds = String(date.getMilliseconds()).padStart(3, '0')
  return `${taipeiTimestamp.format(date).replace(' ', 'T')}.${milliseconds}+08:00`
}

export function normalizeDateInput(value: unknown): string {
  if (!value || typeof value !== 'string') return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''

  const year = parsed.getFullYear()
  const month = String(parsed.getMonth() + 1).padStart(2, '0')
  const day = String(parsed.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Format a Date object to 民國年 format.
 * Example: 2025-04-06 => "114年04月06日"
 */
export function formatROCDate(date: Date): string {
  const rocYear = toROCYear(date.getFullYear())
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${rocYear}年${month}月${day}日`
}

/**
 * Format a Date object to YYYY/MM/DD HH:mm.
 * Example: 2025-04-06T14:30:00 => "2025/04/06 14:30"
 */
export function formatDateTime(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}/${month}/${day} ${hours}:${minutes}`
}

/**
 * Parse a date string (ISO or YYYY-MM-DD) and format as 民國年.
 * Returns the original string if parsing fails.
 */
export function parseAndFormatROC(dateStr: string): string {
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return dateStr
  return formatROCDate(date)
}

/**
 * Format a date string (ISO or YYYY-MM-DD) as YYYY/MM/DD HH:mm.
 * Returns the original string if parsing fails.
 */
export function parseAndFormatDateTime(dateStr: string): string {
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return dateStr
  return formatDateTime(date)
}

export function formatCalendarDateRange(start?: string | null, end?: string | null): string {
  const startDate = start ? start.slice(0, 10).replaceAll('-', '/') : '—'
  const endDate = end ? end.slice(0, 10).replaceAll('-', '/') : '—'
  return startDate === endDate ? startDate : `${startDate}－${endDate}`
}
