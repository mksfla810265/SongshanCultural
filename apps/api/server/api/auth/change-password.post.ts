import { createError, defineEventHandler, readBody } from 'h3'
import { eq } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { useRuntimeConfig } from '#imports'
import { userPayload } from '../../utils/authUser'
import { checkPasswordChange, hashPassword, passwordMatches, type ValidationErrors } from '../../utils/password'
import { destroyOtherSessions, requireSessionUser, resolveSession } from '../../utils/session'

/** Ported from the Laravel backend's AuthController::changePassword. */

function invalid(errors: ValidationErrors): never {
  const message = Object.values(errors)[0]![0]!
  throw createError({ statusCode: 422, message, data: { message, errors } })
}

export default defineEventHandler(async (event) => {
  const input = checkPasswordChange(await readBody(event).catch(() => undefined))
  if ('errors' in input) invalid(input.errors)

  const sessionUser = requireSessionUser(event)
  const db = getDb()
  const [user] = await db.select({ password: schema.users.password }).from(schema.users)
    .where(eq(schema.users.id, sessionUser.id)).limit(1)
  if (!user || !await passwordMatches(input.current, user.password)) {
    invalid({ current_password: ['目前密碼不正確。'] })
  }

  const rounds = Number(useRuntimeConfig().auth.bcryptRounds) || 12
  await db.update(schema.users).set({
    password: await hashPassword(input.next, rounds),
    mustChangePassword: false,
    updatedAt: new Date(),
  }).where(eq(schema.users.id, sessionUser.id))

  // Anyone else signed in with the old password is signed out.
  const session = (await resolveSession(event))!
  await destroyOtherSessions(sessionUser.id, session.id)

  session.user = { ...sessionUser, mustChangePassword: false }
  return { user: userPayload(session.user) }
})
