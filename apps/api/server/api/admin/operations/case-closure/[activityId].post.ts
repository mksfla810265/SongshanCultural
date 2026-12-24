import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../utils/authorization'
import { requireSessionUser } from '../../../../utils/session'
import { closureDetail } from '../../../../services/caseClosures'
import { requireClosureAccess, saveClosureForm } from '../../../../services/caseClosureWrites'
import { changeCase } from '../../../../services/caseWrites'

/** POST /api/admin/operations/case-closure/{id}: saves the closure form. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const user = requireSessionUser(event)
  const application = await changeCase(event, getRouterParam(event, 'activityId'), async (tx, current, input) => {
    await requireClosureAccess(user, current.id, tx)
    await saveClosureForm(tx, current, input)
    return current
  })
  return closureDetail(application, user)
})
