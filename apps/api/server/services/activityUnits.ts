import type { H3Event } from 'h3'
import { and, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { queryInput } from '../utils/input'
import { isoOrNull } from '../utils/taipeiTime'
import { validate } from '../utils/validation'
import { canonicalVenueId, normalizeVenueIds, VENUE_IDS, venueIdAliases, venueName } from '../utils/venueCatalog'
import { venueIdsOf, type BasicInfo } from './applicationForm'
import { basicInfoListPayload } from './applicationSections'
import { STAGES, storedPeriods, type Stage } from './venueBookings'
import { effectiveStatus, workflowLogsOf } from './workflow'

/** The business department's lists of activity units (applications with their applicant). */

const PAGE_SIZE = 10

const apps = schema.applications
const infos = schema.applicationBasicInfos

type StageFilter = [stage: Stage, start: string | null, end: string | null]

function keywordCondition(keyword: string): SQL {
  const pattern = `%${keyword.replace(/[!%_]/g, '!$&')}%`
  const matches = (column: unknown) => sql`LOWER(${column}) LIKE ${pattern} ESCAPE '!'`
  const venueIds = VENUE_IDS.filter((id) => (venueName(id) ?? id).toLowerCase().includes(keyword)).flatMap(venueIdAliases)
  return or(
    matches(apps.id),
    matches(infos.organizationName),
    matches(infos.activityName),
    matches(infos.unifiedBusinessNumber),
    ...[...new Set([keyword, ...venueIds])].map((id) => sql`JSON_CONTAINS(${infos.venueIds}, ${JSON.stringify(id)})`),
  )!
}

/** The period of each venue; the overall dates for every venue when none are given per venue. */
function venuePeriods(basicInfo: BasicInfo): Record<string, any>[] {
  const periods = storedPeriods(basicInfo)
  if (periods.length > 0) return periods
  return venueIdsOf(basicInfo).map((venueId) => ({
    venueId,
    moveIn: { start: basicInfo.moveInStartDate, end: basicInfo.moveInEndDate },
    activity: { start: basicInfo.activityStartDate, end: basicInfo.activityEndDate },
    moveOut: { start: basicInfo.moveOutStartDate, end: basicInfo.moveOutEndDate },
  }))
}

function matchesPeriods(
  basicInfo: BasicInfo | null, venueIds: readonly string[], stages: readonly StageFilter[], anyVenue: boolean,
): boolean {
  const periods = basicInfo ? venuePeriods(basicInfo) : []
  const inVenue = (period: Record<string, any>) => venueIds.length === 0 || venueIds.includes(canonicalVenueId(period.venueId))
  const during = (period: Record<string, any>, [stage, filterStart, filterEnd]: StageFilter) => {
    const start = String(period[stage]?.start ?? '').slice(0, 10)
    const end = String(period[stage]?.end ?? '').slice(0, 10)
    return start !== '' && end !== '' && (!filterStart || end >= filterStart) && (!filterEnd || start <= filterEnd)
  }
  return anyVenue
    ? periods.some(inVenue) && stages.every((filter) => periods.some((period) => during(period, filter)))
    : periods.some((period) => inVenue(period) && stages.every((filter) => during(period, filter)))
}

/**
 * One page of activity units, filtered by keyword, venue and dates. The usage
 * times page (`usageTimes`) also lists rejected units and ones without venue,
 * and lets each date filter match a different venue of the same unit.
 */
export async function activityUnitsPage(event: H3Event, { usageTimes }: { usageTimes: boolean }) {
  const filters = await validate(queryInput(event), {
    page: 'nullable|integer|min:1',
    keyword: 'nullable|string',
    venueIds: 'nullable|string',
    ...Object.fromEntries(STAGES.flatMap((stage) => [`${stage}Start`, `${stage}End`])
      .map((key) => [key, 'nullable|date_format:Y-m-d'])),
  })
  const keyword = String(filters.keyword ?? '').toLowerCase()
  const venueIds = normalizeVenueIds(String(filters.venueIds ?? '').split(','))
  const stages = STAGES.map((stage): StageFilter => [stage, filters[`${stage}Start`] ?? null, filters[`${stage}End`] ?? null])
    .filter(([, start, end]) => start || end)

  const db = getDb()
  const matching = await db.select({
    id: apps.id,
    // The dates are only read when there is a filter to match them against.
    ...(venueIds.length > 0 || stages.length > 0 ? { basicInfo: infos } : {}),
  }).from(apps)
    .innerJoin(schema.users, and(eq(schema.users.id, apps.applicantId), eq(schema.users.role, 'applicant')))
    .leftJoin(infos, eq(infos.applicationId, apps.id))
    .where(and(
      inArray(apps.status, ['draft', 'submitted', 'reviewing', 'approved', 'closed', ...(usageTimes ? ['rejected' as const] : [])]),
      usageTimes ? undefined : sql`(JSON_LENGTH(${infos.venueIds}) > 0 OR JSON_LENGTH(${infos.venueApplicationDates}) > 0)`,
      keyword ? keywordCondition(keyword) : undefined,
    ))
    .orderBy(usageTimes ? desc(apps.updatedAt) : sql`COALESCE(${apps.businessVerifiedAt}, ${apps.createdAt}) DESC`, desc(apps.id)) as
    { id: number; basicInfo?: BasicInfo | null }[]

  const ids = matching
    .filter((row) => row.basicInfo === undefined || matchesPeriods(row.basicInfo, venueIds, stages, usageTimes))
    .map((row) => row.id)
  const totalPages = Math.max(1, Math.ceil(ids.length / PAGE_SIZE))
  const page = Math.min(Number(filters.page ?? 1), totalPages)
  const shown = ids.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const rows = shown.length === 0
    ? []
    : await db.select({ application: apps, applicantName: schema.users.name, basicInfo: infos }).from(apps)
      .innerJoin(schema.users, eq(schema.users.id, apps.applicantId))
      .leftJoin(infos, eq(infos.applicationId, apps.id))
      .where(inArray(apps.id, shown))
  rows.sort((a, b) => shown.indexOf(a.application.id) - shown.indexOf(b.application.id))
  const logs = await workflowLogsOf(shown)
  return {
    items: rows.map(({ application, applicantName, basicInfo }) => ({
      id: String(application.id),
      status: effectiveStatus(application, logs.get(application.id)!),
      filedAt: isoOrNull(application.businessVerifiedAt ?? application.createdAt),
      applicant: { name: applicantName },
      basicInfo: basicInfoListPayload(basicInfo),
    })),
    page,
    pageSize: PAGE_SIZE,
    total: ids.length,
    totalPages,
  }
}
