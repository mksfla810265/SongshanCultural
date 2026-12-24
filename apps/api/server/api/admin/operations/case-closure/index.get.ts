import { defineEventHandler } from 'h3'
import { eq } from 'drizzle-orm'
import { schema } from '@vms/core'
import { requireEventRoles } from '../../../../utils/authorization'
import { queryInput } from '../../../../utils/input'
import { requireSessionUser } from '../../../../utils/session'
import { caseScope } from '../../../../services/caseAccess'
import { closureList } from '../../../../services/caseClosures'

/** GET /api/admin/operations/case-closure?status=: every open case with status `all`, those at one step, or everything. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const user = requireSessionUser(event)
  const { status } = queryInput(event)
  const scope = caseScope(user)
  // Staff see at the manager's step only what they sent there themselves.
  const sentByUser = scope && status === 'review-manager'
    ? eq(schema.caseClosures.statusOverriddenBy, user.id)
    : undefined
  const cases = await closureList([scope, sentByUser], user)
  if (!status) return cases
  return cases.filter((item) => (status === 'all' ? item.closureStatus !== 'completed' : item.closureStatus === status))
})
