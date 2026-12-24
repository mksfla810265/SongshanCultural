import { defineEventHandler } from 'h3'
import { and, eq, gte, inArray, lte } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { ALL_DEPARTMENTS, requireEventRoles } from '../../utils/authorization'
import { hasAnyRole } from '../../utils/authUser'
import { forbidden } from '../../utils/errors'
import { queryInput } from '../../utils/input'
import { requireSessionUser } from '../../utils/session'
import { today } from '../../utils/taipeiTime'
import { validate } from '../../utils/validation'
import { normalizeVenueIds, VENUE_IDS } from '../../utils/venueCatalog'
import { assignedCondition, dateCounts, schedulesForDate, type CalendarScope } from '../../services/activityCalendar'
import { venueIdsOf } from '../../services/applicationForm'

/**
 * GET /api/admin/daily: what is on in the park.
 *   ?date=                               activities open that day, per venue
 *   ?groupBy=activity&date=              activities on site that day, moving in and out included
 *   ?groupBy=activity&startDate=&endDate= the number of activities per day, up to 7 days
 * scope=assigned limits it to the user's own activities; it is the default for
 * operations staff, who may see totals for the whole park but not its details.
 */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ALL_DEPARTMENTS)
  const user = requireSessionUser(event)
  const input = await validate(queryInput(event), {
    date: 'nullable|date_format:Y-m-d',
    scope: 'nullable|in:all,assigned',
    summaryOnly: 'nullable|boolean',
    groupBy: 'nullable|in:activity',
    startDate: 'nullable|required_with:endDate|prohibited_unless:groupBy,activity|date_format:Y-m-d',
    endDate: 'nullable|required_with:startDate|prohibited_unless:groupBy,activity|date_format:Y-m-d|after_or_equal:startDate',
  })

  const isStaff = user.roles.includes('operations_staff')
  const date: string = input.date ?? today()
  const scope: string = input.scope ?? (isStaff ? 'assigned' : 'all')
  const summaryOnly = Boolean(Number(input.summaryOnly ?? 0))
  if (scope === 'all' && (!summaryOnly || input.startDate) && isStaff && !hasAnyRole(user, ['operations_manager'])) {
    throw forbidden()
  }
  if (scope === 'assigned' && !user.roles.some((role) => role === 'operations_manager' || role === 'operations_staff')) {
    throw forbidden()
  }
  const assigned = scope === 'assigned' ? assignedCondition({ department: 'operations', assigneeId: user.id }) : undefined

  if (input.groupBy === 'activity') {
    const calendar: CalendarScope = { conditions: [assigned], submittedOnly: scope === 'all' }
    if (input.startDate) return { counts: await dateCounts(input.startDate, input.endDate, 7, calendar) }

    const schedules = await schedulesForDate(date, calendar)
    return {
      date,
      activityCount: schedules.length,
      venueCount: new Set(schedules.flatMap(({ matching }) => matching.map((period) => period.venueId)).filter(Boolean)).size,
      activities: summaryOnly
        ? []
        : schedules.map(({ application, basicInfo, periods }) => ({
            id: String(application.id),
            activityName: basicInfo.activityName,
            organizationName: basicInfo.organizationName,
            status: application.status,
            venues: periods,
          })),
    }
  }

  const infos = schema.applicationBasicInfos
  const rows = await getDb().select({ id: schema.applications.id, basicInfo: infos }).from(schema.applications)
    .innerJoin(infos, eq(infos.applicationId, schema.applications.id))
    .where(and(
      assigned,
      inArray(schema.applications.status, ['approved', 'submitted', 'reviewing']),
      lte(infos.activityStartDate, date),
      gte(infos.activityEndDate, date),
    ))

  const venues: Record<string, { id: string; activityName: string | null; organizationName: string | null }[]>
    = Object.fromEntries(VENUE_IDS.map((id) => [id, []]))
  const active = new Set<number>()
  for (const { id, basicInfo } of rows) {
    for (const venueId of normalizeVenueIds(venueIdsOf(basicInfo))) {
      active.add(id)
      ;(venues[venueId] ??= []).push({
        id: String(id),
        activityName: basicInfo.activityName,
        organizationName: basicInfo.organizationName,
      })
    }
  }
  return {
    date,
    activityCount: active.size,
    venueCount: Object.values(venues).filter((activities) => activities.length > 0).length,
    venues: summaryOnly ? {} : venues,
  }
})
