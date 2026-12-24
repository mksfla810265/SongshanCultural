import { defineEventHandler } from 'h3'
import { isParkClosureDate } from '#shared/utils/park-closure'
import { requireEventRoles } from '../../../utils/authorization'
import { queryInput, toId } from '../../../utils/input'
import { toDateOnly } from '../../../utils/taipeiTime'
import { validate } from '../../../utils/validation'
import { findConflict } from '../../../services/venueBookings'

/** GET /api/admin/business/venue-conflicts?venueId=&start=&end=&applicationId=: whether the venue is taken then. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['business'])
  const input = await validate(queryInput(event), {
    venueId: 'required|string',
    start: 'required|date',
    end: 'required|date|after_or_equal:start',
    applicationId: 'nullable|string',
  })
  const start = toDateOnly(input.start)!
  const end = toDateOnly(input.end)!
  if (isParkClosureDate(start) || isParkClosureDate(end)) {
    return { conflict: true, message: '除夕休園，請選擇其他日期', conflictWith: null }
  }
  const conflict = await findConflict([{ venueId: input.venueId, start, end }], { exceptApplicationId: toId(input.applicationId) })
  return { conflict: conflict !== null, message: conflict && '所選擇時間該場地已有安排', conflictWith: conflict }
})
