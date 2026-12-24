import { createHash, randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { deleteCookie, getCookie, getRequestHeader, setCookie } from 'h3'
import { and, eq, gt, ne, sql } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { useRuntimeConfig } from '#imports'
import { resolveClientIp } from '#shared/http/requestGuards'
import { roleList, type SessionUser } from './authUser'

/**
 * Login sessions, stored in user_sessions. The httpOnly cookie carries a
 * random token; the table keeps only its SHA-256, so the cookie is the only
 * place a live token exists.
 */

const COOKIE_NAME = 'vms-session'

export interface Session {
  id: string
  user: SessionUser
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function sessionTtlMinutes(): number {
  return Number(useRuntimeConfig().auth.sessionTtlMinutes) || 480
}

/** Client address as this server sees it (same rule as the forwarded header). */
export function clientIp(event: H3Event): string | undefined {
  return resolveClientIp(event.node.req.socket?.remoteAddress, getRequestHeader(event, 'x-forwarded-for')) ?? undefined
}

/** Starts a session for a user who has just proved who they are. */
export async function createSession(event: H3Event, user: SessionUser): Promise<Session> {
  const token = randomBytes(32).toString('base64url')
  const id = hashToken(token)
  const ttlMinutes = sessionTtlMinutes()

  await getDb().insert(schema.userSessions).values({
    id,
    userId: user.id,
    ipAddress: clientIp(event)?.slice(0, 45),
    userAgent: getRequestHeader(event, 'user-agent')?.slice(0, 255),
    expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
  })
  setCookie(event, COOKIE_NAME, token, { ...cookieOptions(), maxAge: ttlMinutes * 60 })

  const session = { id, user }
  event.context.session = session
  return session
}

/**
 * The session the request's cookie belongs to, with its user, or null.
 * Looked up once per request; later calls reuse the result.
 */
export async function resolveSession(event: H3Event): Promise<Session | null> {
  if (event.context.session !== undefined) return event.context.session as Session | null

  const token = getCookie(event, COOKIE_NAME)
  let session: Session | null = null
  // A real token is 43 characters; skip the lookup for anything else.
  if (token && /^[\w-]{43}$/.test(token)) {
    const id = hashToken(token)
    const [row] = await getDb()
      .select({ user: schema.users })
      .from(schema.userSessions)
      .innerJoin(schema.users, eq(schema.users.id, schema.userSessions.userId))
      .where(and(eq(schema.userSessions.id, id), gt(schema.userSessions.expiresAt, sql`CURRENT_TIMESTAMP`)))
      .limit(1)
    if (row) session = { id, user: toSessionUser(row.user) }
  }

  event.context.session = session
  return session
}

export function toSessionUser(user: typeof schema.users.$inferSelect): SessionUser {
  return {
    id: user.id,
    name: user.name,
    account: user.account,
    email: user.email,
    phone: user.phone,
    role: user.role,
    roles: roleList(user.role, user.roles),
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
  }
}

/** Ends the request's session, if any, and clears the cookie. */
export async function destroySession(event: H3Event): Promise<void> {
  const token = getCookie(event, COOKIE_NAME)
  if (token) {
    await getDb().delete(schema.userSessions).where(eq(schema.userSessions.id, hashToken(token)))
  }
  deleteCookie(event, COOKIE_NAME, cookieOptions())
  event.context.session = null
}

/** Ends every other session of a user, e.g. after a password change. */
export async function destroyOtherSessions(userId: number, keepSessionId: string): Promise<void> {
  await getDb().delete(schema.userSessions)
    .where(and(eq(schema.userSessions.userId, userId), ne(schema.userSessions.id, keepSessionId)))
}

/** The signed-in user; only for handlers behind the auth middleware. */
export function requireSessionUser(event: H3Event): SessionUser {
  const session = event.context.session as Session | null | undefined
  if (!session) throw new Error('requireSessionUser called without a session (is the route public?)')
  return session.user
}
