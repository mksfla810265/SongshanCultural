import { defineEventHandler, getRequestHeader, setResponseStatus } from 'h3'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../utils/authorization'
import { bodyInput } from '../../utils/input'
import { clientIp, requireSessionUser } from '../../utils/session'
import { parseTaipei } from '../../utils/taipeiTime'
import { validate } from '../../utils/validation'

/** POST /api/audit/log: an audit entry written by the pages themselves. */
export default defineEventHandler(async (event) => {
  // This request is the audit entry; do not log it a second time.
  event.context.skipAudit = true
  requireEventRoles(event, ['admin'])
  const input = await validate(await bodyInput(event), {
    action: 'required|string|max:100',
    resource: 'nullable|string|max:255',
    metadata: 'nullable|array',
    timestamp: 'nullable|date',
  })
  const now = new Date()
  await getDb().insert(schema.auditLogs).values({
    action: input.action,
    resource: input.resource ?? null,
    metadata: input.metadata ?? null,
    userId: requireSessionUser(event).id,
    ipAddress: clientIp(event)?.slice(0, 45),
    userAgent: (getRequestHeader(event, 'user-agent') ?? '').slice(0, 255),
    eventTime: parseTaipei(input.timestamp) ?? now,
    createdAt: now,
    updatedAt: now,
  })
  setResponseStatus(event, 201)
  return { success: true }
})
