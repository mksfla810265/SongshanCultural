import { defineEventHandler } from 'h3'
import { desc } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { queryInput } from '../../../utils/input'
import { assignedActivityPayload, loadActivities } from '../../../services/activities'
import { requireOperationsDepartment } from '../../../services/assignments'

/** GET /api/admin/assignments?department=operations: every case with whom it is assigned to. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations_manager'])
  requireOperationsDepartment(queryInput(event).department)
  const applications = await getDb().select().from(schema.applications).orderBy(desc(schema.applications.id))
  return (await loadActivities(applications)).map((activity) => assignedActivityPayload(activity))
})
