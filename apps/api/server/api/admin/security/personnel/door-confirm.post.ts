import { defineEventHandler, setResponseStatus } from 'h3'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../../utils/authorization'
import { bodyInput } from '../../../../utils/input'
import { isoOrNull, parseTaipei } from '../../../../utils/taipeiTime'
import { validate } from '../../../../utils/validation'

/** POST /api/admin/security/personnel/door-confirm: records a door opened or closed by security. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['security'])
  const input = await validate(await bodyInput(event), {
    venueId: 'required|string|max:255',
    personnelName: 'required|string|max:255',
    action: 'required|in:open,close',
    approved: 'nullable|boolean',
    timestamp: 'nullable|date',
    applicantSignature: 'nullable|string',
  })

  const now = new Date()
  const timestamp = parseTaipei(input.timestamp) ?? now
  const signature = input.applicantSignature ?? null
  const [result] = await getDb().insert(schema.securityDoorConfirms).values({
    venueId: input.venueId,
    personnelName: input.personnelName,
    action: input.action,
    approved: Boolean(Number(input.approved ?? true)),
    timestamp,
    applicantSignature: signature,
    createdAt: now,
    updatedAt: now,
  })
  setResponseStatus(event, 201)
  return {
    id: String(result.insertId),
    success: true,
    timestamp: isoOrNull(timestamp),
    signatureSavedAt: { applicant: signature ? isoOrNull(now) : null },
  }
})
