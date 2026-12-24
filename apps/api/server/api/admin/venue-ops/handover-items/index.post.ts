import { defineEventHandler, setResponseStatus } from 'h3'
import { schema } from '@vms/core'
import { requireEventRoles } from '../../../../utils/authorization'
import { transaction } from '../../../../utils/db'
import { bodyInput } from '../../../../utils/input'
import { requireSessionUser } from '../../../../utils/session'
import { toDateOnly } from '../../../../utils/taipeiTime'
import { withAttachments } from '../../../../services/attachments'
import { handoverGroupPayload, handoverMessageInput } from '../../../../services/handoverItems'

/** POST /api/admin/venue-ops/handover-items: a new group with its first message. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops'])
  const user = requireSessionUser(event)
  const input = await bodyInput(event)
  const group = await withAttachments(input, async () => [], () => transaction(async (tx) => {
    const { payload, message } = await handoverMessageInput(input, tx, {
      handoverDate: 'required|date',
      title: 'required|string|max:255',
    })
    const now = new Date()
    const created = { createdBy: user.id, createdAt: now, updatedAt: now }
    const [result] = await tx.insert(schema.venueOpsHandoverGroups)
      .values({ handoverDate: toDateOnly(payload.handoverDate)!, title: payload.title, ...created })
    await tx.insert(schema.venueOpsHandoverMessages)
      .values({ ...message, venueOpsHandoverGroupId: result.insertId, ...created })
    return handoverGroupPayload(result.insertId, user, tx)
  }))
  setResponseStatus(event, 201)
  return group
})
