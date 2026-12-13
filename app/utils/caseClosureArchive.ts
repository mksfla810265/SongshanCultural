import type { CaseClosureActivityInfo, CaseClosurePersonnel, CaseClosureReopenInfo, ClosureStatus } from './caseClosure'

export interface CaseClosureArchiveActivity extends CaseClosureActivityInfo, CaseClosurePersonnel, CaseClosureReopenInfo {
  id: string
  activityName?: string | null
  organizationName?: string | null
  applicationStatus: string
  closureStatus: ClosureStatus
  attachmentsPurgeAt?: string | null
  attachmentsPurgedAt?: string | null
  attachmentsPurged?: boolean
}

export interface CaseClosureArchiveRange {
  start: string
  end: string
}

function calendarDate(value?: string | null) {
  const date = value?.trim().slice(0, 10).replaceAll('/', '-') ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return ''
  const time = Date.parse(`${date}T00:00:00Z`)
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(date) ? date : ''
}

function venuePeriods(activity: CaseClosureActivityInfo) {
  const periods = activity.venueApplicationDates
  return Array.isArray(periods) ? periods : periods ? [periods] : []
}

export function normalizeCaseClosureArchiveRange(selection: CaseClosureArchiveRange): CaseClosureArchiveRange | null {
  const start = calendarDate(selection.start)
  const end = calendarDate(selection.end)
  return start && end && start <= end ? { start, end } : null
}

export function caseClosureActivityOverlaps(activity: CaseClosureActivityInfo, range: CaseClosureArchiveRange) {
  const venueDates = venuePeriods(activity).map(period => [calendarDate(period?.activity?.start), calendarDate(period?.activity?.end)])
  const periods = venueDates.filter(([start, end]) => start || end)
  if (!periods.length) {
    periods.push([calendarDate(activity.activityStartDate), calendarDate(activity.activityEndDate)])
  }

  return periods.some(([start, end]) => (start || end) && (start || end) <= range.end && (end || start) >= range.start)
}

export function selectCaseClosureArchiveActivities(
  rows: readonly CaseClosureArchiveActivity[],
  range: CaseClosureArchiveRange,
) {
  return rows.filter(activity => activity.applicationStatus === 'closed'
    && activity.closureStatus === 'completed'
    && caseClosureActivityOverlaps(activity, range))
}

function zipEntrySegment(value: string) {
  return value.normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim().replace(/^[. ]+|[. ]+$/g, '')
}

function truncateName(name: string, maxBytes: number) {
  const encoder = new TextEncoder()
  let result = ''
  let bytes = 0
  for (const character of name) {
    bytes += encoder.encode(character).length
    if (bytes > maxBytes) break
    result += character
  }
  return result.replace(/[. ]+$/g, '')
}

export function caseClosureArchiveHandlers(activity: CaseClosurePersonnel) {
  const assignments = activity.assignments?.length ? activity.assignments : [activity.assignment]
  const handlers = assignments.flatMap(assignment => assignment?.assignee?.name?.trim() || [])
  const fallback = activity.businessHandlerName?.trim()
  return handlers.length ? [...new Set(handlers)] : fallback ? [fallback] : []
}

export function caseClosureArchiveFolder(activity: CaseClosureArchiveActivity) {
  const periods = venuePeriods(activity)
  const moveIn = periods.map(period => calendarDate(period?.moveIn?.start)).filter(Boolean).sort()[0]
    || calendarDate(activity.moveInStartDate)
  const moveOut = periods.map(period => calendarDate(period?.moveOut?.end)).filter(Boolean).sort().at(-1)
    || calendarDate(activity.moveOutEndDate)
  const dateLabel = (date: string, fallback: string) => date ? `${date.slice(0, 4)}-${date.slice(5).replace('-', '')}` : fallback
  const handler = zipEntrySegment(caseClosureArchiveHandlers(activity).join('、')) || '未填承辦人員'
  const organization = zipEntrySegment(activity.organizationName ?? '') || '未填申請單位'
  const title = zipEntrySegment(activity.activityName ?? '') || '未命名活動'
  const dates = `${dateLabel(moveIn, '未填進場日')}-${dateLabel(moveOut, '未填撤場日')}`

  return truncateName(`${dates} (${handler}) ${organization} ${title}`, 190)
}

export function caseClosureArchiveAttachmentName(filename: string, fallback: string) {
  const name = zipEntrySegment(filename) || zipEntrySegment(fallback) || '附件'
  const extension = name.match(/\.[a-z\d]{1,12}$/i)?.[0] ?? ''
  const stem = extension ? name.slice(0, -extension.length) : name
  const safeStem = /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(stem) ? `_${stem}` : stem
  return `${truncateName(safeStem, 105 - extension.length)}${extension}`
}

export function uniqueCaseClosureArchiveName(name: string, taken: Set<string>, extension = '') {
  const stem = extension ? name.slice(0, -extension.length) : name
  let candidate = name
  let suffix = 2
  while (taken.has(candidate.toLowerCase())) {
    candidate = `${stem} (${suffix++})${extension}`
  }
  taken.add(candidate.toLowerCase())
  return candidate
}
