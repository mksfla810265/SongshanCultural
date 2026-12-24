import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../utils/authorization'
import { forbidden, validationError } from '../../../../../utils/errors'
import { requireSessionUser } from '../../../../../utils/session'
import { validate } from '../../../../../utils/validation'
import { isFormEditable } from '../../../../../services/applicationForm'
import { isAssignedToOperations } from '../../../../../services/applications'
import { changeCase, updateApplication } from '../../../../../services/caseWrites'
import { formAccessPayload, NOT_HANDLER } from '../../../../../services/formAccess'
import { recordApprovalRevoked, recordApproved } from '../../../../../services/workflow'

/** POST /api/admin/operations/activities/{id}/approval: approves, or withdraws the approval. Only by whom the case is assigned to. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['operations'])
  const user = requireSessionUser(event)
  return changeCase(event, getRouterParam(event, 'activityId'), async (tx, application, input) => {
    const payload = await validate(input, { approved: 'required|boolean' })
    if (!await isAssignedToOperations(application.id, user.id, tx)) throw forbidden(NOT_HANDLER)

    if (!application.submittedAt) {
      throw validationError({ approved: ['活動單位尚未送出申請，無法核准。'] })
    }
    if (application.status === 'closed') {
      throw validationError({ approved: ['已結案的申請無法變更核准狀態。'] })
    }
    if (isFormEditable(application)) {
      throw validationError({ approved: ['活動單位仍在重填中，請等待重新送出後再核准。'] })
    }

    const approved = Boolean(Number(payload.approved))
    const updated = await updateApplication(tx, application, { status: approved ? 'approved' : 'reviewing' })
    await (approved ? recordApproved : recordApprovalRevoked)(updated, user.id, tx)
    return formAccessPayload(updated, tx)
  })
})
