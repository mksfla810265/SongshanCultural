import { defineEventHandler, getRouterParam } from 'h3'
import { eq } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../../utils/authorization'
import { hasAnyRole, roleList } from '../../../../utils/authUser'
import { notFound } from '../../../../utils/errors'
import { bodyInput, toId } from '../../../../utils/input'
import { destroyOtherSessions, resolveSession } from '../../../../utils/session'
import { validate } from '../../../../utils/validation'
import { findUser, hashNewPassword, staffPayload, STAFF_ROLES } from '../../../../services/accounts'

/** POST /api/admin/staff/{id}/reset-password: sets a password the user must change at the next sign-in. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['admin'])
  const user = await findUser(toId(getRouterParam(event, 'id')))
  if (!user || !hasAnyRole({ roles: roleList(user.role, user.roles) }, STAFF_ROLES)) throw notFound()

  const { password } = await validate(await bodyInput(event), { password: 'required|string|min:1|max:128' })
  await getDb().update(schema.users).set({
    password: await hashNewPassword(password),
    mustChangePassword: true,
    failedLoginAttempts: 0,
    lockedUntil: null,
    updatedAt: new Date(),
  }).where(eq(schema.users.id, user.id))
  // Whoever is signed in with the old password is signed out (an admin resetting their own stays in).
  await destroyOtherSessions(user.id, (await resolveSession(event))!.id)
  return staffPayload(user)
})
