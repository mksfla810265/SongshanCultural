import { defineEventHandler, setResponseStatus } from 'h3'
import { getDb, schema } from '@vms/core'
import { forbidden } from '../../utils/errors'
import { requireSessionUser } from '../../utils/session'
import { requireApplication } from '../../services/applications'
import { applicationPayload } from '../../services/applicationSections'

/** POST /api/applications: starts an empty application for the signed-in applicant. */
export default defineEventHandler(async (event) => {
  const user = requireSessionUser(event)
  if (!user.roles.some((role) => role === 'applicant' || role === 'admin')) {
    throw forbidden('僅活動單位或系統管理員可建立申請案。')
  }

  const now = new Date()
  const [result] = await getDb().insert(schema.applications).values({
    applicantId: user.id,
    status: 'draft',
    completionStatus: {},
    createdAt: now,
    updatedAt: now,
  })
  setResponseStatus(event, 201)
  return applicationPayload(await requireApplication(result.insertId))
})
