import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../utils/authorization'
import { queryInput } from '../../../utils/input'
import { validate } from '../../../utils/validation'
import { venueUtilization } from '../../../services/venueBookings'

/** GET /api/admin/business/venue-utilization?period=month|year&year=&month= */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['business'])
  const input = await validate(queryInput(event), {
    period: 'required|in:month,year',
    year: 'required|integer|between:2000,2100',
    month: 'nullable|required_if:period,month|integer|between:1,12',
  })
  return venueUtilization(Number(input.year), input.period === 'month' ? Number(input.month) : null)
})
