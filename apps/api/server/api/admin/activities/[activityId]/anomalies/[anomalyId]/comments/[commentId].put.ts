import { defineEventHandler, getRouterParam } from 'h3'
import { eq } from 'drizzle-orm'
import { schema } from '@vms/core'
import { ALL_DEPARTMENTS, requireEventRoles } from '../../../../../../../utils/authorization'
import { requireSessionUser } from '../../../../../../../utils/session'
import {
  anomalyCommentInput, anomalyCommentPayload, requireAnomaly, requireAnomalyAccess, requireAnomalyComment, requireAuthor,
} from '../../../../../../../services/anomalies'
import { changeCase } from '../../../../../../../services/caseWrites'

/** PUT /api/admin/activities/{id}/anomalies/{anomalyId}/comments/{commentId}: by its author (or admin). */
export default defineEventHandler((event) => {
  requireEventRoles(event, ALL_DEPARTMENTS)
  const user = requireSessionUser(event)
  return changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    await requireAnomalyAccess(user, application.id, tx)
    const anomaly = await requireAnomaly(application.id, getRouterParam(event, 'anomalyId'), tx)
    const comment = await requireAnomalyComment(anomaly.id, getRouterParam(event, 'commentId'), tx)
    requireAuthor(user, comment.createdBy)
    const values = await anomalyCommentInput(input, tx)
    await tx.update(schema.activityAnomalyComments).set({ ...values, updatedAt: new Date() })
      .where(eq(schema.activityAnomalyComments.id, comment.id))
    return anomalyCommentPayload(comment.id, user, tx)
  })
})
