import { and, asc, eq, inArray, isNotNull, sql, type SQL } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { isParkClosureDate } from '#shared/utils/park-closure'
import { validationError } from '../utils/errors'
import { isRecord } from '../utils/input'
import { addDays, eachDate } from '../utils/taipeiTime'
import { text } from '../utils/values'
import { canonicalVenueId, normalizeVenueIds, venueName } from '../utils/venueCatalog'
import { isFormEditable, venueIdsOf, type Application, type BasicInfo } from './applicationForm'

/** Which activities use which venue on a day: moving in, open, or moving out. */

const STAGES = ['moveIn', 'activity', 'moveOut'] as const
type Stage = (typeof STAGES)[number]

interface DateRange {
  start: string | null
  end: string | null
}

export interface VenuePeriod extends Record<Stage, DateRange> {
  venueId: string
  venueName: string | null
}

export interface Schedule {
  application: Application
  basicInfo: BasicInfo
  periods: VenuePeriod[]
}

function scheduleDate(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const date = value.trim().replaceAll('/', '-').slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null
}

/** The dates of each venue; the overall dates for every venue when none are given per venue. */
export function venuePeriods(basicInfo: BasicInfo): VenuePeriod[] {
  const stored = basicInfo.venueApplicationDates
  let periods: Record<string, any>[] = (isRecord(stored) && stored.venueId !== undefined
    ? [stored]
    : Object.values(stored ?? {})).filter(isRecord)

  if (periods.length === 0) {
    const ranges = {
      moveIn: { start: basicInfo.moveInStartDate, end: basicInfo.moveInEndDate },
      activity: { start: basicInfo.activityStartDate, end: basicInfo.activityEndDate },
      moveOut: { start: basicInfo.moveOutStartDate, end: basicInfo.moveOutEndDate },
    }
    const venueIds = normalizeVenueIds(venueIdsOf(basicInfo))
    periods = (venueIds.length > 0 ? venueIds : ['']).map((venueId) => ({ venueId, ...ranges }))
  }

  return periods.map((period) => {
    const venueId = canonicalVenueId(period.venueId)
    const range = (stage: Stage) => ({ start: scheduleDate(period[stage]?.start), end: scheduleDate(period[stage]?.end) })
    return {
      venueId,
      venueName: text(period.venueName) || venueName(venueId),
      moveIn: range('moveIn'),
      activity: range('activity'),
      moveOut: range('moveOut'),
    }
  })
}

function includesDate(period: VenuePeriod, date: string): boolean {
  return STAGES.some((stage) => {
    const { start, end } = period[stage]
    return start !== null && end !== null && start <= date && date <= end
  })
}

/** Condition: someone is assigned to the application (from one department, or one person). */
export function assignedCondition({ department, assigneeId }: { department?: 'operations' | 'business'; assigneeId?: number } = {}): SQL {
  const conditions = [sql`${schema.applicationAssignments.applicationId} = ${schema.applications.id}`]
  if (department) conditions.push(sql`${schema.applicationAssignments.department} = ${department}`)
  if (assigneeId !== undefined) conditions.push(sql`${schema.applicationAssignments.assigneeId} = ${assigneeId}`)
  return sql`EXISTS (SELECT 1 FROM ${schema.applicationAssignments} WHERE ${sql.join(conditions, sql` AND `)})`
}

export interface CalendarScope {
  conditions?: (SQL | undefined)[]
  /** Only applications that are submitted, assigned and closed for editing. */
  submittedOnly?: boolean
  venueId?: string | null
}

async function eligibleSchedules({ conditions = [], submittedOnly = false, venueId }: CalendarScope): Promise<Schedule[]> {
  const rows = await getDb().select({ application: schema.applications, basicInfo: schema.applicationBasicInfos })
    .from(schema.applications)
    .innerJoin(schema.applicationBasicInfos, eq(schema.applicationBasicInfos.applicationId, schema.applications.id))
    .where(and(
      ...conditions,
      ...(submittedOnly
        ? [
            assignedCondition(),
            isNotNull(schema.applications.submittedAt),
            inArray(schema.applications.status, ['submitted', 'reviewing', 'approved']),
          ]
        : []),
    ))
    .orderBy(asc(schema.applications.id))

  const wanted = venueId ? canonicalVenueId(venueId) : null
  return rows
    .filter(({ application }) => !submittedOnly || !isFormEditable(application))
    .map(({ application, basicInfo }) => ({
      application,
      basicInfo,
      periods: venuePeriods(basicInfo).filter((period) => wanted === null || period.venueId === wanted),
    }))
}

/** Activities using a venue on the date, each with the periods that match. None on a park closure day. */
export async function schedulesForDate(date: string, scope: CalendarScope): Promise<(Schedule & { matching: VenuePeriod[] })[]> {
  if (isParkClosureDate(date)) return []
  return (await eligibleSchedules(scope))
    .map((schedule) => ({ ...schedule, matching: schedule.periods.filter((period) => includesDate(period, date)) }))
    .filter(({ matching }) => matching.length > 0)
}

/** The number of activities on each day of the range. */
export async function dateCounts(startDate: string, endDate: string, maxDays: number, scope: CalendarScope): Promise<Record<string, number>> {
  if (addDays(startDate, maxDays - 1) < endDate) {
    throw validationError({ endDate: [`查詢日期範圍最多為 ${maxDays} 天。`] })
  }
  const dates = eachDate(startDate, endDate)
  const counts = Object.fromEntries(dates.map((date) => [date, 0]))
  const openDates = dates.filter((date) => !isParkClosureDate(date))
  if (openDates.length > 0) {
    for (const { periods } of await eligibleSchedules(scope)) {
      for (const date of openDates) {
        if (periods.some((period) => includesDate(period, date))) counts[date]!++
      }
    }
  }
  return counts
}
