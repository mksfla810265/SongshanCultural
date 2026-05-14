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
