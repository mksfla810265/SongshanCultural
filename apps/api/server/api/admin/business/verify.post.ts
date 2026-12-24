import { defineEventHandler } from 'h3'
import { requireEventRoles } from '../../../utils/authorization'
import { transaction } from '../../../utils/db'
import { bodyInput } from '../../../utils/input'
import { withLock } from '../../../utils/lock'
import { requireSessionUser } from '../../../utils/session'
import { isoOrNull } from '../../../utils/taipeiTime'
import { validate } from '../../../utils/validation'
import { hashNewPassword } from '../../../services/accounts'
import {
  activityUnitInput, checkActivityUnit, createActivityUnit, updateActivityUnit,
} from '../../../services/activityUnitWrites'
import { generateApplicantPassword } from '../../../services/applicantPassword'
import { withAttachments } from '../../../services/attachments'
import { changeCase } from '../../../services/caseWrites'

/** POST /api/admin/business/verify: registers an activity unit, or with `applicationId` changes one. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['business'])
  const user = requireSessionUser(event)
  const body = await bodyInput(event)
  const { applicationId } = await validate(body, { applicationId: 'nullable|string' })

  const create = async () => {
    const input = await activityUnitInput(body)
    const passwordHash = await hashNewPassword(generateApplicantPassword())
    return withAttachments(body, async () => [], () => transaction(async (tx) => {
      await checkActivityUnit(input, null, tx)
      return createActivityUnit(tx, input, passwordHash, user.id)
    }))
  }
  const update = () => changeCase(event, applicationId, async (tx, current) => {
    const input = await activityUnitInput(body)
    await checkActivityUnit(input, current, tx)
    return updateActivityUnit(tx, current, input)
  })
  // One at a time, or two requests could both find the same venue free.
  const application = await withLock('vms:venue-bookings', '其他人員正在儲存場地安排，請稍後再試。', applicationId ? update : create)
  return {
    applicationId: String(application.id),
    status: application.status,
    message: applicationId ? '資料修改成功' : '活動單位建立成功',
    approvedAt: null,
    verifiedAt: isoOrNull(application.businessVerifiedAt),
    applicantUserId: String(application.applicantId),
  }
})
