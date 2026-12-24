import { defineEventHandler, getRouterParam } from 'h3'
import { getDb } from '@vms/core'
import { requireEventRoles } from '../../../../utils/authorization'
import { forbidden, notFound } from '../../../../utils/errors'
import { requireSessionUser } from '../../../../utils/session'
import { loadActivities, venueActivityDetailPayload } from '../../../../services/activities'
import { requireApplication } from '../../../../services/applications'
import { isCaseInScope, OUT_OF_SCOPE } from '../../../../services/caseAccess'

/** GET /api/admin/venue-ops/activities/{id} */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops', 'operations', 'business'])
  const user = requireSessionUser(event)
  const application = await requireApplication(getRouterParam(event, 'activityId'))
  if (!await isCaseInScope(user, application.id, getDb())) {
    // To venue operations a case nobody has been assigned to does not exist yet.
    throw user.roles.includes('operations_staff') ? forbidden(OUT_OF_SCOPE) : notFound()
  }
  const [activity] = await loadActivities([application])
  return venueActivityDetailPayload(activity!)
})
