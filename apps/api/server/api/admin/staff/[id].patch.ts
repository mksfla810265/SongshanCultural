import { defineEventHandler, getRouterParam } from 'h3'
import { eq } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { notFound, validationError } from '../../../utils/errors'
import { bodyInput, toId } from '../../../utils/input'
import { requireSessionUser } from '../../../utils/session'
import { validate } from '../../../utils/validation'
import { findUser, normalizeRoles, staffPayload, STAFF_ROLES } from '../../../services/accounts'

/** PATCH /api/admin/staff/{id}: roles and whether the account is active. Nobody can deactivate their own account. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['admin'])
  const user = await findUser(toId(getRouterParam(event, 'id')))
  if (!user) throw notFound()

  const input = await validate(await bodyInput(event), {
    roles: 'sometimes|required|array|min:1',
    'roles.*': `required|in:${STAFF_ROLES.join(',')}`,
    isActive: 'sometimes|boolean',
  })
  const isActive = input.isActive === undefined ? undefined : Boolean(Number(input.isActive))
  if (isActive === false && user.id === requireSessionUser(event).id) {
    throw validationError({ isActive: ['無法停用自己的帳號'] })
  }

  await getDb().update(schema.users).set({
    ...(input.roles ? normalizeRoles(input.roles) : {}),
    ...(isActive !== undefined ? { isActive } : {}),
    updatedAt: new Date(),
  }).where(eq(schema.users.id, user.id))
  return staffPayload((await findUser(user.id))!)
})
