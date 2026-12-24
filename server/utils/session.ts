import type { H3Event } from 'h3'
import { getCookie, setCookie as h3SetCookie, deleteCookie } from 'h3'

const COOKIE_NAME = 'vms-session'
const DEFAULT_MAX_AGE = 60 * 60 * 8 // 8 hours

/**
 * Read the session token from the httpOnly cookie.
 * Returns the token string or null if not present.
 */
export function getVmsSession(event: H3Event): string | null {
  return getCookie(event, COOKIE_NAME) ?? null
}

/**
 * Reads the subject claim of a session token for log and trace correlation.
 * The signature is NOT checked here (the backend does that on every proxied
 * call), so the result must never be used for an access decision.
 *
 * Returns undefined when the token carries no subject, and 'unknown' when it
 * cannot be read at all.
 */
export function readClaimedUserId(token: string): string | undefined {
  try {
    const payloadBase64 = token.split('.')[1]
    if (!payloadBase64) {
      throw new Error('Malformed token')
    }

    const payload = JSON.parse(
      Buffer.from(payloadBase64, 'base64url').toString('utf-8'),
    )
    const id = payload?.sub ?? payload?.userId ?? payload?.id
    if (id === undefined || id === null) return undefined

    return /^[\w.@:-]{1,128}$/.test(String(id)) ? String(id) : 'unknown'
  } catch {
    return 'unknown'
  }
}

/**
 * Set the session token as an httpOnly, secure, sameSite=strict cookie.
 */
export function setVmsSession(
  event: H3Event,
  token: string,
  maxAge: number = DEFAULT_MAX_AGE,
): void {
  h3SetCookie(event, COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge,
  })
}

/**
 * Clear the session cookie.
 */
export function clearVmsSession(event: H3Event): void {
  deleteCookie(event, COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  })
}
