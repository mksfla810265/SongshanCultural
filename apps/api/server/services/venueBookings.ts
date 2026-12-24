import { and, eq, gte, inArray, isNotNull, lte, ne, or } from 'drizzle-orm'
import type { MySqlColumn } from 'drizzle-orm/mysql-core'
import { getDb, schema } from '@vms/core'
import { getParkClosureDates, isParkClosureDate } from '#shared/utils/park-closure'
import type { Db } from '../utils/db'
import { isRecord } from '../utils/input'
import { addDays, eachDate, toDateOnly } from '../utils/taipeiTime'
import { list } from '../utils/values'
import { canonicalVenueId, normalizeVenueIds, UTILIZATION_AREAS, VENUE_IDS, venueName } from '../utils/venueCatalog'
import { venueIdsOf, type BasicInfo } from './applicationForm'

/** When venues are taken: finding conflicts between applications, and how much each venue is used. */

export const STAGES = ['moveIn', 'activity', 'moveOut'] as const
export type Stage = (typeof STAGES)[number]

export interface DateRange {
  start: string
  end: string
}

interface StageRange extends DateRange {
  stage: Stage
}

/** The stored period of each venue, as entered; none when the application only has overall dates. */
export function storedPeriods(basicInfo: BasicInfo | null | undefined): Record<string, any>[] {
  const stored = basicInfo?.venueApplicationDates
  if (isRecord(stored)) return stored.venueId === undefined ? Object.values(stored).filter(isRecord) : [stored]
  return list(stored).filter(isRecord)
}

function rangesOf(period: Record<string, any>): StageRange[] {
  return STAGES.flatMap((stage) => {
    const start = toDateOnly(period[stage]?.start)
    const end = toDateOnly(period[stage]?.end)
    return start && end ? [{ stage, start, end }] : []
  })
}

function overallRanges(basicInfo: BasicInfo): StageRange[] {
  return rangesOf({
    moveIn: { start: basicInfo.moveInStartDate, end: basicInfo.moveInEndDate },
    activity: { start: basicInfo.activityStartDate, end: basicInfo.activityEndDate },
    moveOut: { start: basicInfo.moveOutStartDate, end: basicInfo.moveOutEndDate },
  })
}

/** Sharing only a day the park is closed is not an overlap. */
export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  const start = a.start > b.start ? a.start : b.start
  const end = a.end < b.end ? a.end : b.end
  return start < end || (start === end && !isParkClosureDate(start))
}

/** When an application takes the venue. */
function venueRanges(basicInfo: BasicInfo, venueId: string): StageRange[] {
  const ranges = storedPeriods(basicInfo).filter((period) => canonicalVenueId(period.venueId) === venueId).flatMap(rangesOf)
  if (ranges.length > 0) return ranges
  return normalizeVenueIds(venueIdsOf(basicInfo)).includes(venueId) ? overallRanges(basicInfo) : []
}

/** The first other application that takes a venue during one of the ranges, or null. */
export async function findConflict(
  wanted: readonly (DateRange & { venueId: string })[],
  { exceptApplicationId = null as number | null } = {},
  db: Db = getDb(),
) {
  const infos = schema.applicationBasicInfos
  const rows = await db.select({ basicInfo: infos }).from(schema.applications)
    .innerJoin(infos, eq(infos.applicationId, schema.applications.id))
    .where(and(
      ne(schema.applications.status, 'closed'),
      exceptApplicationId === null ? undefined : ne(schema.applications.id, exceptApplicationId),
    ))
    .orderBy(schema.applications.id)

  for (const range of wanted) {
    const venueId = canonicalVenueId(range.venueId)
    for (const { basicInfo } of rows) {
      const taken = venueRanges(basicInfo, venueId).find((other) => rangesOverlap(range, other))
      if (taken) {
        return {
          applicationId: String(basicInfo.applicationId),
          activityName: basicInfo.activityName,
          organizationName: basicInfo.organizationName,
          ...taken,
        }
      }
    }
  }
  return null
}

const percentage = (used: number, total: number) => Math.round((used / total) * 10_000) / 100

/** Days each venue is taken in a month, or in a year when `month` is null. */
export async function venueUtilization(year: number, month: number | null) {
  const pad = (value: number) => String(value).padStart(2, '0')
  const start = `${year}-${pad(month ?? 1)}-01`
  const nextMonth = month === null || month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`
  const end = addDays(nextMonth, -1)
  const closures = new Set(getParkClosureDates(start, end))
  const openDates = eachDate(start, end).filter((date) => !closures.has(date))
  const totalDays = openDates.length

  const infos = schema.applicationBasicInfos
  const touches = (from: MySqlColumn, to: MySqlColumn) => and(lte(from, end), gte(to, start))
  const rows = await getDb().select({ basicInfo: infos }).from(schema.applications)
    .innerJoin(infos, eq(infos.applicationId, schema.applications.id))
    .where(and(
      isNotNull(schema.applications.businessVerifiedAt),
      inArray(schema.applications.status, ['draft', 'submitted', 'reviewing', 'approved', 'closed']),
      or(
        touches(infos.moveInStartDate, infos.moveInEndDate),
        touches(infos.activityStartDate, infos.activityEndDate),
        touches(infos.moveOutStartDate, infos.moveOutEndDate),
      ),
    ))

  const taken = new Map(VENUE_IDS.map((venueId) => [venueId, new Set<string>()]))
  const take = (venueId: string, ranges: readonly DateRange[]) => {
    const days = taken.get(venueId)
    if (!days) return
    for (const range of ranges) {
      for (const date of eachDate(range.start > start ? range.start : start, range.end < end ? range.end : end)) {
        if (!closures.has(date)) days.add(date)
      }
    }
  }
  for (const { basicInfo } of rows) {
    const periods = storedPeriods(basicInfo).map((period) => ({ venueId: canonicalVenueId(period.venueId), ranges: rangesOf(period) }))
    if (periods.some(({ venueId, ranges }) => venueId && ranges.length > 0)) {
      for (const { venueId, ranges } of periods) take(venueId, ranges)
    } else {
      for (const venueId of normalizeVenueIds(venueIdsOf(basicInfo))) take(venueId, overallRanges(basicInfo))
    }
  }

  const usage = (venueId: string, name: string, sourceVenueIds: readonly string[]) => {
    const usedDays = new Set(sourceVenueIds.flatMap((id) => [...taken.get(id) ?? []])).size
    return {
      venueId,
      venueName: name,
      usedDays,
      availableDays: totalDays - usedDays,
      totalDays,
      utilizationRate: percentage(usedDays, totalDays),
    }
  }
  return {
    period: { type: month === null ? 'year' : 'month', year, month, startDate: start, endDate: end, totalDays },
    venues: VENUE_IDS.map((venueId) => usage(venueId, venueName(venueId) ?? venueId, [venueId])),
    areas: UTILIZATION_AREAS.map((area) => {
      const venues = area.venues.map((venue) => usage(venue.venueId, venue.venueName, venue.sourceVenueIds))
      const usedVenueDays = venues.reduce((sum, venue) => sum + venue.usedDays, 0)
      const totalVenueDays = totalDays * venues.length
      return {
        areaId: area.areaId,
        areaName: area.areaName,
        venueCount: venues.length,
        usedVenueDays,
        availableVenueDays: totalVenueDays - usedVenueDays,
        totalVenueDays,
        utilizationRate: percentage(usedVenueDays, totalVenueDays),
        venues,
      }
    }),
  }
}
