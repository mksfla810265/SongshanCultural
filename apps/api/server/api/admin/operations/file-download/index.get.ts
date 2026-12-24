import { defineEventHandler, setHeader } from 'h3'
import { requireEventRoles } from '../../../../utils/authorization'
import { requireSessionUser } from '../../../../utils/session'
import { archiveList } from '../../../../services/caseClosures'

/** GET /api/admin/operations/file-download: the closed cases. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['operations_manager'])
  setHeader(event, 'Cache-Control', 'private, no-store')
  return archiveList(requireSessionUser(event))
})
