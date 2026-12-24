import { defineEventHandler, getRouterParam } from 'h3'
import { getDb } from '@vms/core'
import { requireEventRoles } from '../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../utils/session'
import { requireApplication } from '../../../../../services/applications'
import { requireOperationsHandler } from '../../../../../services/caseAccess'
import { formAccessPayload, NOT_HANDLER } from '../../../../../services/formAccess'

/** GET /api/admin/operations/activities/{id}/form-blocks: which parts of the form are open, and the review history. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const application = await requireApplication(getRouterParam(event, 'activityId'))
  await requireOperationsHandler(requireSessionUser(event), application.id, NOT_HANDLER, getDb())
  return formAccessPayload(application)
})
