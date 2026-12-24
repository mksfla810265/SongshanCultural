import { defineEventHandler, getRouterParam, setResponseStatus } from 'h3'
import { schema } from '@vms/core'
import { ALL_DEPARTMENTS, requireEventRoles } from '../../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../../utils/session'
import {
  anomalyCommentInput, anomalyCommentPayload, requireAnomaly, requireAnomalyAccess,
} from '../../../../../../../services/anomalies'
import { changeCase } from '../../../../../../../services/caseWrites'

/** POST /api/admin/activities/{id}/anomalies/{anomalyId}/comments */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ALL_DEPARTMENTS)
  const user = requireSessionUser(event)
  const payload = await changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    await requireAnomalyAccess(user, application.id, tx)
    const anomaly = await requireAnomaly(application.id, getRouterParam(event, 'anomalyId'), tx)
    const values = await anomalyCommentInput(input, tx)
    const now = new Date()
    const [result] = await tx.insert(schema.activityAnomalyComments)
      .values({ ...values, activityAnomalyId: anomaly.id, createdBy: user.id, createdAt: now, updatedAt: now })
    return anomalyCommentPayload(result.insertId, user, tx)
  })
  setResponseStatus(event, 201)
  return payload
})
