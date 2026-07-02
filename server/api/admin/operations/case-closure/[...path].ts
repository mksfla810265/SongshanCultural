import { getQuery, getRouterParam, readBody } from 'h3'
import type { Role } from '~~/shared/types'

export default defineEventHandler(async (event) => {
  const path = getRouterParam(event, 'path') || ''
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  if (event.method === 'GET') {
    const query = getQuery(event)
    const roles = ((event.context.user?.roles ?? []) as Role[])
    const isOperationsStaffOnly = roles.includes('operations_staff')
      && !roles.includes('operations_manager')
      && !roles.includes('admin')
    const scopedQuery = isOperationsStaffOnly
      ? {
          ...query,
          department: 'operations',
          assignedOnly: 'true',
          assigneeId: String(event.context.user?.id ?? ''),
          userId: String(event.context.user?.id ?? ''),
        }
      : query

    return proxyToBackend(event, `/admin/operations/case-closure/${path}`, { query: scopedQuery })
  }

  const body = await readBody(event)
  return proxyToBackend(event, `/admin/operations/case-closure/${path}`, { method: event.method, body })
})
