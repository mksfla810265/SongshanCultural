import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../utils/authorization'
import { activityUnitsPage } from '../../../services/activityUnits'

/** GET /api/admin/business/activity-units */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['operations', 'business'])
  return activityUnitsPage(event, { usageTimes: false })
})
