import { defineEventHandler, getRouterParam } from 'h3'
import { requireEventRoles } from '../../../../../../utils/authorization'
import { queryInput } from '../../../../../../utils/input'
import { changeScopedCase } from '../../../../../../services/caseAccess'
import { reopenInspection } from '../../../../../../services/safetyInspectionWrites'

/** DELETE /api/admin/operations/activities/{id}/safety/{initial|reinspection}: opens the latest inspection for changes. */
export default defineEventHandler((event) => {
  requireEventRoles(event, ['operations'])
  return changeScopedCase(event, (tx, application, input) =>
    reopenInspection(tx, application, getRouterParam(event, 'inspectionType'), { ...queryInput(event), ...input }))
})
