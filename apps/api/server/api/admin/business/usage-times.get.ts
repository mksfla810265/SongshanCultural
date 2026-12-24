import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../utils/authorization'
import { activityUnitsPage } from '../../../services/activityUnits'

/** GET /api/admin/business/usage-times */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['business'])
  return activityUnitsPage(event, { usageTimes: true })
})
