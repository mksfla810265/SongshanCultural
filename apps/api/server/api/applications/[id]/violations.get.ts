import { defineEventHandler, getRouterParam } from 'h3'
import { desc, eq } from 'drizzle-orm'
import { getDb, loadSignatureImages, schema } from '@vms/core'
import { requireSessionUser } from '../../../utils/session'
import { requireReadableApplication } from '../../../services/applications'
import { violationPayload } from '../../../services/violations'

/** GET /api/applications/{id}/violations: the violation records of the activity, newest first. */
export default defineEventHandler(async (event) => {
  const application = await requireReadableApplication(getRouterParam(event, 'id'), requireSessionUser(event))
  const rows = await getDb().select().from(schema.venueOpsViolations)
    .where(eq(schema.venueOpsViolations.applicationId, application.id))
    .orderBy(desc(schema.venueOpsViolations.id))
  await loadSignatureImages(getDb(), 'violation', rows)
  return rows.map(violationPayload)
})
