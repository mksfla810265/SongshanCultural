import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../utils/authorization'
import { activityPersonnel } from '../../../../services/activityPersonnel'

/** GET /api/admin/security/personnel?date=&startDate=&endDate=&venueId= */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['security'])
  return activityPersonnel(event)
})
