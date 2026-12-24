import { defineEventHandler, getRouterParam, setResponseStatus } from 'h3'
import { requireEventRoles } from '../../../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../../../utils/session'
import { changeCase } from '../../../../../../../../services/caseWrites'
import { deleteExtraEntry, requireDoorAccess } from '../../../../../../../../services/doorAccess'

/** DELETE .../door-access/entries/{entryId}: extra days only. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops'])
  const user = requireSessionUser(event)
  await changeCase(event, getRouterParam(event, 'activityId'), async (tx, application) => {
    await requireDoorAccess(user, application.id, tx)
    await deleteExtraEntry(tx, application, getRouterParam(event, 'entryId'))
  })
  setResponseStatus(event, 204)
  return null
})
