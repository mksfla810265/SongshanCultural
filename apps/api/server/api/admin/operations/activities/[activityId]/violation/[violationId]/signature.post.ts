import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../../../../../utils/authorization'
import { forbidden } from '../../../../../../../utils/errors'

/** POST /api/admin/operations/activities/{id}/violation/{violationId}/signature: refused, signing is for venue operations. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['operations'])
  throw forbidden('沒有權限儲存此單位簽名。')
})
