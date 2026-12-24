import { defineEventHandler, getRouterParam } from 'h3'
import { getDb } from '@vms/core'
import { requireEventRoles } from '../../../../utils/authorization'
import { requireSessionUser } from '../../../../utils/session'
import { requireApplication } from '../../../../services/applications'
import { closureDetail } from '../../../../services/caseClosures'
import { requireClosureAccess } from '../../../../services/caseClosureWrites'

/** GET /api/admin/operations/case-closure/{id} */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const user = requireSessionUser(event)
  const application = await requireApplication(getRouterParam(event, 'activityId'))
  await requireClosureAccess(user, application.id, getDb())
  return closureDetail(application, user)
})
