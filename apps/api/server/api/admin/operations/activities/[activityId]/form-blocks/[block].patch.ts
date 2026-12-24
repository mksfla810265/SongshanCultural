import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../../utils/authorization'
import { httpError } from '../../../../../../utils/errors'
import { requireSessionUser } from '../../../../../../utils/session'
import { validate } from '../../../../../../utils/validation'
import { BLOCK_KEYS, editableBlocks, isFormEditable } from '../../../../../../services/applicationForm'
import { requireOperationsHandler } from '../../../../../../services/caseAccess'
import { changeCase } from '../../../../../../services/caseWrites'
import { formAccessPayload, NOT_HANDLER, openBlocks, requireReopenable } from '../../../../../../services/formAccess'

/** PATCH /api/admin/operations/activities/{id}/form-blocks/{block}: opens or locks a single block. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['operations'])
  const user = requireSessionUser(event)
  const block = decodeURIComponent(getRouterParam(event, 'block') ?? '')
  if (!BLOCK_KEYS.includes(block)) throw httpError(404, '找不到指定的表單區塊。')

  return changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    const payload = await validate(input, { locked: 'required|boolean' })
    const locked = Boolean(Number(payload.locked))
    await requireOperationsHandler(user, application.id, NOT_HANDLER, tx)
    requireReopenable(application)
    const others = editableBlocks(application).filter((key) => key !== block)
    const updated = await openBlocks(tx, application, locked ? others : [...others, block], user.id, {
      startsRevision: !locked && !isFormEditable(application),
    })
    return formAccessPayload(updated, tx)
  })
})
