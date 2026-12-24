import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../utils/authorization'
import { queryInput } from '../../../../utils/input'
import { requireSessionUser } from '../../../../utils/session'
import { toDateOnly } from '../../../../utils/taipeiTime'
import { validate } from '../../../../utils/validation'
import { handoverGroupsPayload } from '../../../../services/handoverItems'

/** GET /api/admin/venue-ops/handover-items?startDate=&endDate= */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops'])
  const input = await validate(queryInput(event), {
    startDate: 'required|date',
    endDate: 'required|date|after_or_equal:startDate',
  })
  return { groups: await handoverGroupsPayload(toDateOnly(input.startDate)!, toDateOnly(input.endDate)!, requireSessionUser(event)) }
})
