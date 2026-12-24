import { defineEventHandler, setHeader } from 'h3'
import { eq } from 'drizzle-orm'
import { schema } from '@vms/core'
import { requireEventRoles } from '../../../../../utils/authorization'
import { httpError } from '../../../../../utils/errors'
import { requireSessionUser } from '../../../../../utils/session'
import { hashNewPassword } from '../../../../../services/accounts'
import { applicantPayload } from '../../../../../services/activities'
import { generateApplicantPassword } from '../../../../../services/applicantPassword'
import { usersById } from '../../../../../services/applications'
import { changeScopedCase } from '../../../../../services/caseAccess'
import { recordInitialOpened } from '../../../../../services/workflow'

/**
 * POST /api/admin/venue-ops/activities/{id}/applicant-password: gives the
 * applicant a new password. Only its hash is stored, so this response is the
 * one place it can be read.
 */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations'])
  const password = generateApplicantPassword()
  const hash = await hashNewPassword(password)
  const applicant = await changeScopedCase(event, async (tx, application) => {
    const user = (await usersById([application.applicantId], tx)).get(application.applicantId)
    if (user?.role !== 'applicant') throw httpError(422, 'Application does not have an applicant account.')

    await tx.update(schema.users).set({ password: hash, isActive: true, updatedAt: new Date() })
      .where(eq(schema.users.id, user.id))
    await tx.delete(schema.userSessions).where(eq(schema.userSessions.userId, user.id))
    if (user.password === '') await recordInitialOpened(application, requireSessionUser(event).id, tx)
    return { ...user, password: hash }
  })
  setHeader(event, 'Cache-Control', 'no-store, private')
  return { success: true, applicant: applicantPayload(applicant), credentials: { account: applicant.account, password } }
})
