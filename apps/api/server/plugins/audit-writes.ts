import { getDb, schema } from '@vms/core'
import { getRequestHeader } from 'h3'
import { defineNitroPlugin } from '#imports'
import type { Session } from '../utils/session'
import { clientIp } from '../utils/session'

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * audit_logs entry for every successful write this API handles itself, in the
 * Laravel backend's format (AuditWriteMiddleware: "記錄管理者執行的所有功能").
 * Requests passed on to the backend are skipped: it records those itself.
 *
 * A handler can set event.context.auditUserId (the user the action concerned,
 * e.g. logout, which ends the session) or event.context.skipAudit.
 */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('afterResponse', async (event) => {
    const status = event.node.res.statusCode
    const path = (event.path || '').split('?')[0]!
    if (
      !WRITE_METHODS.has(event.method)
      || !path.startsWith('/api/')
      || status < 200 || status >= 300
      || event.context.handledByBackend
      || event.context.skipAudit
    ) {
      return
    }

    const resource = path.slice(1) // Laravel's $request->path(): "api/..."
    const session = event.context.session as Session | null | undefined
    const now = new Date()
    try {
      await getDb().insert(schema.auditLogs).values({
        action: `${event.method.toLowerCase()}.${resource}`,
        resource,
        metadata: { method: event.method, status, route: null },
        userId: (event.context.auditUserId as number | undefined) ?? session?.user.id ?? null,
        ipAddress: clientIp(event)?.slice(0, 45),
        userAgent: (getRequestHeader(event, 'user-agent') ?? '').slice(0, 255),
        eventTime: now,
        createdAt: now,
        updatedAt: now,
      })
    } catch (error) {
      // Auditing must not affect the request, which has already been answered.
      console.warn('[audit] audit_logs write failed:', error)
    }
  })
})
