import { and, asc, eq, getTableColumns, gte, lte, or, sql, type SQL } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import type { Input } from '../utils/input'
import { toDateOnly, today } from '../utils/taipeiTime'
import { validate } from '../utils/validation'
import { venueIdAliases } from '../utils/venueCatalog'
import { loadActivities, venueActivityPayload } from './activities'
import { dateCounts, schedulesForDate } from './activityCalendar'

/** The activity lists of the venue operations and activity search pages. `scope` limits them to some cases. */

const infos = schema.applicationBasicInfos

/** Activities whose dates meet the conditions on their basic information. */
export async function activitiesWhere(conditions: (SQL | undefined)[], venueId: string | null = null) {
  const applications = await getDb().select(getTableColumns(schema.applications)).from(schema.applications)
    .innerJoin(infos, eq(infos.applicationId, schema.applications.id))
    .where(and(...conditions))
    .orderBy(asc(schema.applications.id))
  return (await loadActivities(applications)).map((activity) => venueActivityPayload(activity, venueId))
}

/** Activities on site between two dates, or on one date (today by default); optionally in one venue. */
async function activitiesOnSite(query: Input, scope: SQL | undefined) {
  const input = await validate(query, {
    date: 'nullable|date', startDate: 'nullable|date', endDate: 'nullable|date', venueId: 'nullable|string',
  })
  const date = toDateOnly(input.date) ?? today()
  const isRange = input.startDate && input.endDate
  const start = isRange ? toDateOnly(input.startDate)! : date
  const end = isRange ? toDateOnly(input.endDate)! : date
  return activitiesWhere([
    scope,
    lte(infos.moveInStartDate, end),
    gte(infos.moveOutEndDate, start),
    input.venueId
      ? or(...venueIdAliases(input.venueId).map((id) => sql`JSON_CONTAINS(${infos.venueIds}, ${JSON.stringify(id)})`))
      : undefined,
  ], input.venueId ?? null)
}

/** For the daily schedule: the submitted activities of a day, or how many there are on each day of a range. */
async function scheduledActivities(query: Input, scope: SQL | undefined) {
  const input = await validate(query, {
    date: 'nullable|date_format:Y-m-d',
    startDate: 'nullable|required_with:endDate|date_format:Y-m-d',
    endDate: 'nullable|required_with:startDate|date_format:Y-m-d|after_or_equal:startDate',
    venueId: 'nullable|string',
  })
  const calendar = { conditions: [scope], submittedOnly: true, venueId: input.venueId }
  if (input.startDate) return { counts: await dateCounts(input.startDate, input.endDate, 42, calendar) }

  const schedules = await schedulesForDate(input.date ?? today(), calendar)
  return (await loadActivities(schedules.map(({ application }) => application))).map((activity) => ({
    ...venueActivityPayload(activity, input.venueId ?? null),
    status: activity.application.status,
  }))
}

export function venueActivities(query: Input, scope: SQL | undefined) {
  return query.scheduleScope === 'daily' ? scheduledActivities(query, scope) : activitiesOnSite(query, scope)
}
