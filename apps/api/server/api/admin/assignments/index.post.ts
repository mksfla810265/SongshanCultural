import { defineEventHandler } from 'h3'
import { and, eq, notInArray } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { hasAnyRole, roleList } from '../../../utils/authUser'
import { httpError } from '../../../utils/errors'
import { bodyInput } from '../../../utils/input'
import { requireSessionUser } from '../../../utils/session'
import { exists, validate } from '../../../utils/validation'
import { list } from '../../../utils/values'
import { findApplication, usersById } from '../../../services/applications'
import { assignmentPayload, assignmentsByApplication, requireOperationsDepartment } from '../../../services/assignments'
import { changeCase } from '../../../services/caseWrites'

/** POST /api/admin/assignments: sets who in operations handles a case (nobody, with an empty list). */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations_manager'])
  const user = requireSessionUser(event)
  const input = await bodyInput(event)
  requireOperationsDepartment(input.department)

  const userExists = exists(async (id) => (await usersById([Number(id)], getDb())).size > 0)
  const payload = await validate(input, {
    applicationId: ['required', 'integer', exists(async (id) => await findApplication(id) !== null)],
    assigneeId: ['nullable', 'integer', userExists],
    assigneeIds: 'nullable|array',
    'assigneeIds.*': ['integer', userExists],
  })
  const chosen = payload.assigneeIds ? list(payload.assigneeIds) : [payload.assigneeId]
  const assigneeIds = [...new Set(chosen.filter(Boolean).map(Number))]
  for (const assignee of (await usersById(assigneeIds)).values()) {
    if (!hasAnyRole({ roles: roleList(assignee.role, assignee.roles) }, ['operations'])) {
      throw httpError(422, 'Assignee does not belong to this department.')
    }
  }

  return changeCase(event, payload.applicationId, async (tx, application) => {
    const table = schema.applicationAssignments
    await tx.delete(table).where(and(
      eq(table.applicationId, application.id),
      eq(table.department, 'operations'),
      assigneeIds.length > 0 ? notInArray(table.assigneeId, assigneeIds) : undefined,
    ))
    const now = new Date()
    if (assigneeIds.length > 0) {
      await tx.insert(table)
        .values(assigneeIds.map((assigneeId) => ({
          applicationId: application.id, department: 'operations' as const, assigneeId,
          assignedBy: user.id, assignedAt: now, createdAt: now, updatedAt: now,
        })))
        .onDuplicateKeyUpdate({ set: { assignedBy: user.id, assignedAt: now, updatedAt: now } })
    }
    return ((await assignmentsByApplication([application.id], tx)).get(application.id) ?? []).map(assignmentPayload)
  })
})
