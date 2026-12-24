import { defineEventHandler, getRouterParam, setResponseStatus } from 'h3'
import { requireEventRoles } from '../../../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../../../utils/session'
import { changeCase } from '../../../../../../../../services/caseWrites'
import { addExtraEntry, requireDoorAccess } from '../../../../../../../../services/doorAccess'

/** POST .../door-access/venues/{venueId}/extra-entries: a day outside the application. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops'])
  const user = requireSessionUser(event)
  const row = await changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    await requireDoorAccess(user, application.id, tx)
    return addExtraEntry(tx, application, input, user.id, getRouterParam(event, 'venueId'))
  })
  setResponseStatus(event, 201)
  return row
})
