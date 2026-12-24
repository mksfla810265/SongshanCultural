import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { forbidden } from '../../../../../utils/errors'
import { requireSessionUser } from '../../../../../utils/session'
import { requireApplication } from '../../../../../services/applications'
import { managesOperations } from '../../../../../services/caseAccess'
import { closurePrintout } from '../../../../../services/caseClosures'

/** GET /api/admin/operations/case-closure/{id}/print */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  if (!managesOperations(requireSessionUser(event))) throw forbidden('只有維運管理人員及管理員可以列印結案紀錄。')
  return closurePrintout(await requireApplication(getRouterParam(event, 'activityId')))
})
