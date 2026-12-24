import { createError, getRouterParam, setHeader } from 'h3'
import { requireEventRoles } from '~~/server/utils/authorization'
import { proxyToBackend } from '~~/server/utils/proxy'
import { PERMISSION_MAP } from '~~/shared/constants/roles'

export default defineEventHandler(async (event) => {
  await requireEventRoles(event, PERMISSION_MAP['operations:approve'])
  const activityId = getRouterParam(event, 'activityId') || ''
  if (!/^\d+$/.test(activityId)) throw createError({ statusCode: 404 })

  setHeader(event, 'Cache-Control', 'private, no-store')
  return proxyToBackend(event, `/admin/operations/file-download/${activityId}`, { query: {} })
})
