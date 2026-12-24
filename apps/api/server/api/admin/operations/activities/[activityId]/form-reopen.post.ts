import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../utils/session'
import { validate } from '../../../../../utils/validation'
import { BLOCK_KEYS } from '../../../../../services/applicationForm'
import { requireOperationsHandler } from '../../../../../services/caseAccess'
import { changeCase } from '../../../../../services/caseWrites'
import { formAccessPayload, NOT_HANDLER, openBlocks, requireReopenable } from '../../../../../services/formAccess'

/** POST /api/admin/operations/activities/{id}/form-reopen: sends the chosen blocks back to the applicant. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['operations'])
  const user = requireSessionUser(event)
  return changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    const { blocks } = await validate(input, {
      blocks: 'required|array|min:1',
      'blocks.*': `required|string|in:${BLOCK_KEYS.join(',')}`,
    })
    await requireOperationsHandler(user, application.id, NOT_HANDLER, tx)
    requireReopenable(application)
    return formAccessPayload(await openBlocks(tx, application, blocks, user.id, { startsRevision: true }), tx)
  })
})
