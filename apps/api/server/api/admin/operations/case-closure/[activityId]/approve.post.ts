import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../utils/session'
import { closureDetail } from '../../../../../services/caseClosures'
import { approveClosure } from '../../../../../services/caseClosureWrites'
import { changeCase } from '../../../../../services/caseWrites'

/** POST /api/admin/operations/case-closure/{id}/approve */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations_manager'])
  const user = requireSessionUser(event)
  const application = await changeCase(event, getRouterParam(event, 'activityId'), (tx, current, input) =>
    approveClosure(tx, current, input, user), { evenIfLocked: true })
  return closureDetail(application, user)
})
