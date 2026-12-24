import { defineEventHandler, getRouterParam, sendNoContent } from 'h3'
import { requireEventRoles } from '../../../../../../../utils/authorization'
import { changeScopedCase } from '../../../../../../../services/caseAccess'
import { deleteViolation } from '../../../../../../../services/violations'

/** DELETE /api/admin/operations/activities/{id}/violation/{violationId} */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  await changeScopedCase(event, (tx, application) =>
    deleteViolation(tx, application, getRouterParam(event, 'violationId')))
  return sendNoContent(event)
})
