// Shared by the page app and the API, so both refuse the same dates.
//
// Lunar New Year's Day minus one day, in Gregorian year order from 1901 to 2100.
// https://source.dot.net/System.Private.CoreLib/src/runtime/src/libraries/System.Private.CoreLib/src/System/Globalization/ChineseLunisolarCalendar.cs.html
const lunarNewYearsEveDates = [
  '02-18', '02-07', '01-28', '02-15', '02-03', '01-24', '02-12', '02-01', '01-21', '02-09', // 1901–1910
  '01-29', '02-17', '02-05', '01-25', '02-13', '02-02', '01-22', '02-10', '01-31', '02-19',
  '02-07', '01-27', '02-15', '02-04', '01-23', '02-12', '02-01', '01-22', '02-09', '01-29',
  '02-16', '02-05', '01-25', '02-13', '02-03', '01-23', '02-10', '01-30', '02-18', '02-07',
  '01-26', '02-14', '02-04', '01-24', '02-12', '02-01', '01-21', '02-09', '01-28', '02-16',
  '02-05', '01-26', '02-13', '02-02', '01-23', '02-11', '01-30', '02-17', '02-07', '01-27', // 1951–1960
  '02-14', '02-04', '01-24', '02-12', '02-01', '01-20', '02-08', '01-29', '02-16', '02-05',
  '01-26', '02-14', '02-02', '01-22', '02-10', '01-30', '02-17', '02-06', '01-27', '02-15',
  '02-04', '01-24', '02-12', '02-01', '02-19', '02-08', '01-28', '02-16', '02-05', '01-26',
  '02-14', '02-03', '01-22', '02-09', '01-30', '02-18', '02-06', '01-27', '02-15', '02-04',
  '01-23', '02-11', '01-31', '01-21', '02-08', '01-28', '02-17', '02-06', '01-25', '02-13', // 2001–2010
  '02-02', '01-22', '02-09', '01-30', '02-18', '02-07', '01-27', '02-15', '02-04', '01-24',
  '02-11', '01-31', '01-21', '02-09', '01-28', '02-16', '02-05', '01-25', '02-12', '02-02',
  '01-22', '02-10', '01-30', '02-18', '02-07', '01-27', '02-14', '02-03', '01-23', '02-11',
  '01-31', '01-21', '02-09', '01-29', '02-16', '02-05', '01-25', '02-13', '02-01', '01-22',
  '02-10', '01-31', '02-18', '02-07', '01-27', '02-14', '02-03', '01-23', '02-11', '02-01', // 2051–2060
  '01-20', '02-08', '01-28', '02-16', '02-04', '01-25', '02-13', '02-02', '01-22', '02-10',
  '01-30', '02-18', '02-06', '01-26', '02-14', '02-04', '01-23', '02-11', '02-01', '01-21',
  '02-08', '01-28', '02-16', '02-05', '01-25', '02-13', '02-02', '01-23', '02-09', '01-29',
  '02-17', '02-06', '01-26', '02-14', '02-04', '01-24', '02-11', '01-31', '01-20', '02-08',
]

const lunarNewYearsEveByYear = new Map<number, string>()
let lunarCalendar: Intl.DateTimeFormat | undefined

function normalizeDate(date: string): string | undefined {
  const value = date.replaceAll('/', '-')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return

  const parsed = new Date(`${value}T00:00:00Z`)
  if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value) return value
}

function getLunarNewYearsEve(year: number): string {
  const knownDate = lunarNewYearsEveDates[year - 1901]
  if (knownDate) return `${year}-${knownDate}`

  const cached = lunarNewYearsEveByYear.get(year)
  if (cached !== undefined) return cached

  lunarCalendar ??= new Intl.DateTimeFormat('en-US-u-ca-chinese', {
    month: 'numeric',
    day: 'numeric',
    timeZone: 'UTC',
  })
  if (lunarCalendar.resolvedOptions().calendar !== 'chinese') return ''

  const date = new Date(0)
  date.setUTCFullYear(year, 0, 21)

  // The first day of the lunar year falls between January 21 and February 20.
  while (date.getUTCMonth() < 2) {
    const parts = lunarCalendar.formatToParts(date)
    const month = parts.find(part => part.type === 'month')?.value
    const day = parts.find(part => part.type === 'day')?.value
    if (month === '1' && day === '1') {
      date.setUTCDate(date.getUTCDate() - 1)
      const eve = date.toISOString().slice(0, 10)
      lunarNewYearsEveByYear.set(year, eve)
      return eve
    }
    date.setUTCDate(date.getUTCDate() + 1)
  }

  lunarNewYearsEveByYear.set(year, '')
  return ''
}

export function isParkClosureDate(date: string): boolean {
  const value = normalizeDate(date)
  return value !== undefined && getLunarNewYearsEve(Number(value.slice(0, 4))) === value
}

export function getParkClosureDates(startDate: string, endDate: string): string[] {
  const start = normalizeDate(startDate)
  const end = normalizeDate(endDate)
  if (!start || !end || start > end) return []

  const dates: string[] = []
  const endYear = Number(end.slice(0, 4))
  for (let year = Number(start.slice(0, 4)); year <= endYear; year++) {
    const date = getLunarNewYearsEve(year)
    if (date >= start && date <= end) dates.push(date)
  }
  return dates
}
