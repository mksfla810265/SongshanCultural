import { defineEventHandler, getRouterParam, setHeader } from 'h3'
import { requireEventRoles } from '../../../../utils/authorization'
import { notFound } from '../../../../utils/errors'
import { requireApplication } from '../../../../services/applications'
import { caseFileIds, filesById } from '../../../../services/attachments'
import { closurePrintout } from '../../../../services/caseClosures'

/** GET /api/admin/operations/file-download/{id}: the record and the files of a closed case. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations_manager'])
  setHeader(event, 'Cache-Control', 'private, no-store')
  const application = await requireApplication(getRouterParam(event, 'activityId'))
  if (application.status !== 'closed') throw notFound()
  const ids = await caseFileIds(application.id)
  const files = await filesById(ids)
  return {
    record: await closurePrintout(application),
    attachments: ids.map((id) => {
      const file = files.get(id)
      return { id, filename: file?.filename || id, missing: file?.purgedAt !== null }
    }),
  }
})
