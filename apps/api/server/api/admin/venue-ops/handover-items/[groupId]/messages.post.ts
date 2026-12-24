import { defineEventHandler, getRouterParam, setResponseStatus } from 'h3'
import { eq } from 'drizzle-orm'
import { schema } from '@vms/core'
import { requireEventRoles } from '../../../../../utils/authorization'
import { transaction } from '../../../../../utils/db'
import { notFound } from '../../../../../utils/errors'
import { bodyInput, toId } from '../../../../../utils/input'
import { requireSessionUser } from '../../../../../utils/session'
import { withAttachments } from '../../../../../services/attachments'
import { handoverMessageInput, handoverMessagePayload } from '../../../../../services/handoverItems'

/** POST /api/admin/venue-ops/handover-items/{groupId}/messages */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops'])
  const user = requireSessionUser(event)
  const input = await bodyInput(event)
  const payload = await withAttachments(input, async () => [], () => transaction(async (tx) => {
    const groups = schema.venueOpsHandoverGroups
    const [group] = await tx.select({ id: groups.id }).from(groups).where(eq(groups.id, toId(getRouterParam(event, 'groupId')) ?? 0))
    if (!group) throw notFound()
    const { message } = await handoverMessageInput(input, tx)
    const now = new Date()
    const [result] = await tx.insert(schema.venueOpsHandoverMessages)
      .values({ ...message, venueOpsHandoverGroupId: group.id, createdBy: user.id, createdAt: now, updatedAt: now })
    return handoverMessagePayload(result.insertId, user, tx)
  }))
  setResponseStatus(event, 201)
  return payload
})
