import { randomBytes } from 'node:crypto'
import { createError, defineEventHandler, readBody } from 'h3'
import { and, eq, sql } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { useRuntimeConfig } from '#imports'
import { userPayload } from '../../utils/authUser'
import { hashPassword, needsRehash, passwordMatches } from '../../utils/password'
import { createSession, toSessionUser } from '../../utils/session'

/** Ported from the Laravel backend's AuthController::login. */

const taipeiTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

function fail(statusCode: number, message: string, code?: string): never {
  throw createError({ statusCode, message, data: { message, ...(code ? { code } : {}) } })
}

// Compared against when the account does not exist, so a wrong account takes
// as long as a wrong password.
let dummyHash: Promise<string> | undefined

export default defineEventHandler(async (event) => {
  const body = await readBody<{ account?: unknown; password?: unknown }>(event).catch(() => undefined)
  const account = typeof body?.account === 'string' ? body.account : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!account || !password) {
    fail(400, '請輸入帳號和密碼')
  }

  const config = useRuntimeConfig().auth
  const maxAttempts = Number(config.loginMaxAttempts) || 5
  const lockoutMinutes = Number(config.loginLockoutMinutes) || 15
  const rounds = Number(config.bcryptRounds) || 12

  const db = getDb()
  const [user] = account.length <= 255
    ? await db.select().from(schema.users).where(eq(schema.users.account, account)).limit(1)
    : []

  if (user?.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    fail(423, `帳號已鎖定，請於 ${taipeiTime.format(user.lockedUntil)} 後再試`)
  }

  if (user && !user.isActive) {
    fail(403, '帳號已停用')
  }

  if (!user) {
    dummyHash ??= hashPassword(randomBytes(16).toString('hex'), rounds)
    await passwordMatches(password, await dummyHash)
    fail(401, '帳號或密碼錯誤')
  }

  if (!await passwordMatches(password, user.password)) {
    // One statement, so concurrent failures cannot lose a count. MariaDB
    // applies the assignments in order: locked_until still sees the old count.
    await db.execute(sql`
      UPDATE users SET
        locked_until = IF(failed_login_attempts + 1 >= ${maxAttempts}, CURRENT_TIMESTAMP + INTERVAL ${lockoutMinutes} MINUTE, locked_until),
        failed_login_attempts = IF(failed_login_attempts + 1 >= ${maxAttempts}, 0, failed_login_attempts + 1),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ${user.id}`)
    fail(401, '帳號或密碼錯誤')
  }

  const sessionUser = toSessionUser(user)
  if (sessionUser.roles.includes('applicant')) {
    const [closed] = await db.select({ id: schema.applications.id }).from(schema.applications)
      .where(and(eq(schema.applications.applicantId, user.id), eq(schema.applications.status, 'closed')))
      .limit(1)
    if (closed) {
      fail(403, '此活動已結案，活動單位帳號目前無法登入。', 'ACTIVITY_CLOSED')
    }
  }

  const rehash = needsRehash(user.password, rounds)
  if (user.failedLoginAttempts !== 0 || user.lockedUntil !== null || rehash) {
    await db.update(schema.users).set({
      failedLoginAttempts: 0,
      lockedUntil: null,
      // The cost setting changed: store the password with the current one.
      ...(rehash ? { password: await hashPassword(password, rounds) } : {}),
      updatedAt: new Date(),
    }).where(eq(schema.users.id, user.id))
  }

  await createSession(event, sessionUser)
  return { user: userPayload(sessionUser) }
})
