import { defineEventHandler, getHeader, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { clientIp, requireSessionUser } from '../../../../../utils/session'
import { closureDetail } from '../../../../../services/caseClosures'
import { changeClosureStatus } from '../../../../../services/caseClosureWrites'
import { changeCase } from '../../../../../services/caseWrites'

/** POST /api/admin/operations/case-closure/{id}/status: moves the case to another step. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const user = requireSessionUser(event)
  const ip = clientIp(event) ?? null
  const userAgent = getHeader(event, 'user-agent') ?? null
  const application = await changeCase(event, getRouterParam(event, 'activityId'), (tx, current, input) =>
    changeClosureStatus(tx, current, input, { user, ip, userAgent }), { evenIfLocked: true })
  return closureDetail(application, user)
})
