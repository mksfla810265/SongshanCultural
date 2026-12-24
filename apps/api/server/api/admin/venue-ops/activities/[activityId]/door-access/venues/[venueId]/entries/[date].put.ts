import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../../../../utils/session'
import { changeCase } from '../../../../../../../../../services/caseWrites'
import { requireDoorAccess, saveEntry } from '../../../../../../../../../services/doorAccess'

/** PUT .../door-access/venues/{venueId}/entries/{date}: the times of a day, or that nobody entered. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['venue_ops'])
  const user = requireSessionUser(event)
  return changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    await requireDoorAccess(user, application.id, tx)
    return saveEntry(tx, application, input, user.id, {
      venueId: getRouterParam(event, 'venueId'),
      date: getRouterParam(event, 'date'),
    })
  })
})
