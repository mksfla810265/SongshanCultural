import { defineEventHandler, getRouterParam } from 'h3'
import { eq } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { notFound } from '../../../utils/errors'
import { bodyInput, toId } from '../../../utils/input'
import { validate } from '../../../utils/validation'
import { findUser, normalizeRoles, staffPayload, STAFF_ROLES } from '../../../services/accounts'

/** PATCH /api/admin/staff/{id}: roles and whether the account is active. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['admin'])
  const user = await findUser(toId(getRouterParam(event, 'id')))
  if (!user) throw notFound()

  const input = await validate(await bodyInput(event), {
    roles: 'sometimes|required|array|min:1',
    'roles.*': `required|in:${STAFF_ROLES.join(',')}`,
    isActive: 'sometimes|boolean',
  })
  await getDb().update(schema.users).set({
    ...(input.roles ? normalizeRoles(input.roles) : {}),
    ...(input.isActive !== undefined ? { isActive: Boolean(Number(input.isActive)) } : {}),
    updatedAt: new Date(),
  }).where(eq(schema.users.id, user.id))
  return staffPayload((await findUser(user.id))!)
})
