import { setHeader } from 'h3'
import { requireEventRoles } from '~~/server/utils/authorization'
import { proxyToBackend } from '~~/server/utils/proxy'
import { PERMISSION_MAP } from '~~/shared/constants/roles'

export default defineEventHandler(async (event) => {
  await requireEventRoles(event, PERMISSION_MAP['operations:approve'])
  setHeader(event, 'Cache-Control', 'private, no-store')
  return proxyToBackend(event, '/admin/operations/file-download', { query: {} })
})
