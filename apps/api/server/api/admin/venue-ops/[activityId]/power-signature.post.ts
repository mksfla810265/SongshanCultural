import { defineEventHandler, setResponseStatus } from 'h3'
import { CONTAINERS } from '@vms/core'
import { requireEventRoles } from '../../../../utils/authorization'
import { deleteBlobs } from '../../../../utils/blobs'
import { requireSessionUser } from '../../../../utils/session'
import { changeScopedCase } from '../../../../services/caseAccess'
import { savePowerSignature } from '../../../../services/powerRecords'

/** POST /api/admin/venue-ops/{id}/power-signature */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops'])
  const user = requireSessionUser(event)
  const uploaded: string[] = []
  try {
    const record = await changeScopedCase(event, (tx, application, input) =>
      savePowerSignature(tx, application, input, user.id, (path) => uploaded.push(path)))
    setResponseStatus(event, 201)
    return record
  } catch (error) {
    await deleteBlobs(CONTAINERS.signatures, uploaded)
    throw error
  }
})
