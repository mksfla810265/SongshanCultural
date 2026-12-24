import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../../../utils/session'
import { changeCase } from '../../../../../../../../services/caseWrites'
import { requireDoorAccess, signEntry } from '../../../../../../../../services/doorAccess'

/** POST .../door-access/entries/{entryId}/signature */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops'])
  const user = requireSessionUser(event)
  return changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    await requireDoorAccess(user, application.id, tx)
    return signEntry(tx, application, input, user.id, getRouterParam(event, 'entryId'))
  })
})
