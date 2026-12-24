import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../utils/authorization'
import { activityPersonnel } from '../../../services/activityPersonnel'

/** GET /api/admin/electrical/venue-usage-confirmation: the same activities security sees. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['electrical'])
  return activityPersonnel(event)
})
