/**
 * Calendar and clock helpers. Every date in the system is Taipei time, and
 * Taiwan has no daylight saving time, so the offset is fixed. No Nitro
 * imports on purpose, so the rules can be unit-tested alone.
 */

const OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

const DATE_TIME = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i

function isRealDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** A date or date-time as sent by the browser; without a zone it is Taipei time. Null when it is not one. */
export function parseTaipei(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value !== 'string') return null

  const match = DATE_TIME.exec(value.trim())
  if (!match) return null
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map((part) => Number(part ?? 0)) as [number, number, number, number, number, number]
  if (!isRealDate(year, month, day) || hour > 23 || minute > 59 || second > 59) return null

  const zone = match[7]
  let offset = OFFSET_MS
  if (zone && zone.toUpperCase() === 'Z') {
    offset = 0
  } else if (zone) {
    const digits = zone.replace(/\D/g, '')
    offset = (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2))) * 60_000 * (zone.startsWith('-') ? -1 : 1)
  }
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second) - offset)
}

/** 'YYYY-MM-DD' in Taipei. */
export function taipeiDate(date: Date): string {
  return new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10)
}

/** 'HH:MM' in Taipei. */
export function taipeiTime(date: Date): string {
  return new Date(date.getTime() + OFFSET_MS).toISOString().slice(11, 16)
}

/** Minute of the hour (the same in every whole-hour zone). */
export function minuteOf(date: Date): number {
  return date.getUTCMinutes()
}

/** Today in Taipei, 'YYYY-MM-DD'. */
export function today(): string {
  return taipeiDate(new Date())
}

/** 'YYYY-MM-DD' from anything parseTaipei accepts, or null. */
export function toDateOnly(value: unknown): string | null {
  const date = parseTaipei(value)
  return date && taipeiDate(date)
}

/** Midnight of a 'YYYY-MM-DD' date, as DATE columns are sent to the pages. */
export function dateIso(date: string | null | undefined): string | null {
  return date ? `${date}T00:00:00+08:00` : null
}

/** ISO 8601 in Taipei time, whole seconds: 2026-12-24T17:06:48+08:00. Null stays null. */
export function isoOrNull(date: Date | null | undefined): string | null {
  return date ? `${new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 19)}+08:00` : null
}

/** 'YYYY-MM-DD' plus a number of days. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

/** Whole days from one 'YYYY-MM-DD' date to another (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

/** Every date from `start` to `end`, both included. */
export function eachDate(start: string, end: string): string[] {
  const dates: string[] = []
  for (let date = start; date <= end; date = addDays(date, 1)) dates.push(date)
  return dates
}

/** 0 (Sunday) to 6. */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

/** Midnight in Taipei at the start of a 'YYYY-MM-DD' date. */
export function startOfDay(date: string): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) - OFFSET_MS)
}

/** The last second of a 'YYYY-MM-DD' date in Taipei. */
export function endOfDay(date: string): Date {
  return new Date(startOfDay(date).getTime() + DAY_MS - 1000)
}
