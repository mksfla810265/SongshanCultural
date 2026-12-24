import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../../../utils/session'
import { changeCase } from '../../../../../../../../services/caseWrites'
import { requireDoorAccess, resetEntry } from '../../../../../../../../services/doorAccess'

/** POST .../door-access/entries/{entryId}/reset: reopens a record both sides have signed. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops'])
  const user = requireSessionUser(event)
  return changeCase(event, getRouterParam(event, 'activityId'), async (tx, application) => {
    await requireDoorAccess(user, application.id, tx)
    return resetEntry(tx, application, user.id, getRouterParam(event, 'entryId'))
  })
})
