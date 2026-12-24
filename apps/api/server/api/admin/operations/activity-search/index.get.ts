import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../utils/authorization'
import { queryInput } from '../../../../utils/input'
import { venueActivities } from '../../../../services/venueActivities'

/** GET /api/admin/operations/activity-search: read-only, also cases assigned to others. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['operations'])
  return venueActivities(queryInput(event), undefined)
})
