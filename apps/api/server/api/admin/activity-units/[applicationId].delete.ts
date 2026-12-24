import { defineEventHandler, getRouterParam } from 'h3'
import { eq, inArray } from 'drizzle-orm'
import { CONTAINERS, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { deleteBlobs } from '../../../utils/blobs'
import { transaction } from '../../../utils/db'
import { notFound } from '../../../utils/errors'
import { findApplication, usersById } from '../../../services/applications'
import { caseFileIds, fileIdsOutsideCase, filesById, withAttachmentLock } from '../../../services/attachments'
import { requireCaseUnlocked } from '../../../services/caseWrites'

/** DELETE /api/admin/activity-units/{id}: the application with everything in it, its files, and the applicant's account. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['business'])
  // The lock keeps the files from being attached elsewhere between the check and the deletion.
  await withAttachmentLock(async () => {
    const { files, signatures } = await transaction(async (tx) => {
      const application = await findApplication(getRouterParam(event, 'applicationId'), tx, { lock: true })
      if (!application) throw notFound()
      await requireCaseUnlocked(application, tx)

      const fileIds = await caseFileIds(application.id, tx)
      const usedElsewhere = await fileIdsOutsideCase(application.id, tx)
      const files = [...(await filesById(fileIds.filter((id) => !usedElsewhere.has(id)), tx)).values()]
      const signatures = await tx.select({ path: schema.signatures.path }).from(schema.signatures)
        .where(eq(schema.signatures.applicationId, application.id))

      await tx.delete(schema.signatures).where(eq(schema.signatures.applicationId, application.id))
      if (files.length > 0) {
        await tx.delete(schema.uploadedFiles).where(inArray(schema.uploadedFiles.id, files.map((file) => file.id)))
      }
      await tx.delete(schema.applications).where(eq(schema.applications.id, application.id))

      const applicant = (await usersById([application.applicantId], tx)).get(application.applicantId)
      const [other] = await tx.select({ id: schema.applications.id }).from(schema.applications)
        .where(eq(schema.applications.applicantId, application.applicantId)).limit(1)
      if (applicant?.role === 'applicant' && !other) {
        await tx.delete(schema.users).where(eq(schema.users.id, applicant.id))
      }
      return { files, signatures }
    })
    await deleteBlobs(CONTAINERS.attachments, files.map((file) => file.path))
    await deleteBlobs(CONTAINERS.signatures, signatures.map((signature) => signature.path))
  })
  return { success: true, message: '活動單位與相關資料已完全刪除' }
})
