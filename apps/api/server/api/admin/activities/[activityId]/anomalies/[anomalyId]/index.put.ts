import { defineEventHandler, getRouterParam } from 'h3'
import { eq } from 'drizzle-orm'
import { schema } from '@vms/core'
import { ALL_DEPARTMENTS, requireEventRoles } from '../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../utils/session'
import {
  anomalyInput, anomalyPayload, requireAnomaly, requireAnomalyAccess, requireAuthor,
} from '../../../../../../services/anomalies'
import { changeCase } from '../../../../../../services/caseWrites'

/** PUT /api/admin/activities/{id}/anomalies/{anomalyId}: by its author (or admin). */
export default defineEventHandler((event) => {
  requireEventRoles(event, ALL_DEPARTMENTS)
  const user = requireSessionUser(event)
  return changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    await requireAnomalyAccess(user, application.id, tx)
    const anomaly = await requireAnomaly(application.id, getRouterParam(event, 'anomalyId'), tx)
    requireAuthor(user, anomaly.createdBy)
    const values = await anomalyInput(application.id, input, tx)
    await tx.update(schema.activityAnomalies).set({ ...values, updatedAt: new Date() })
      .where(eq(schema.activityAnomalies.id, anomaly.id))
    return anomalyPayload(anomaly.id, user, tx)
  })
})
