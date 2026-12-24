/**
 * Password hashes, compatible with the Laravel backend (bcrypt, `$2y$`).
 * Used by the API (login, change password) and the seeders.
 */
import bcrypt from 'bcryptjs'

const BCRYPT_HASH = /^\$2[aby]\$(\d{2})\$[./A-Za-z0-9]{53}$/

/** Cost of a bcrypt hash, or undefined when the value is not one. */
export function bcryptCost(hash: string): number | undefined {
  const match = BCRYPT_HASH.exec(hash)
  return match ? Number(match[1]) : undefined
}

/** Laravel's passwordMatches(): a stored bcrypt hash that matches. */
export async function passwordMatches(plain: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored || bcryptCost(stored) === undefined) return false
  return bcrypt.compare(plain, stored)
}

/** Hash::needsRehash(): the configured cost has changed since the hash was made. */
export function needsRehash(stored: string, rounds: number): boolean {
  return bcryptCost(stored) !== rounds
}

/**
 * Hash::make(). bcryptjs writes the `$2b$` prefix; `$2y$` is the same
 * algorithm and the only one PHP's password_get_info() calls bcrypt, so the
 * Laravel backend keeps recognising hashes written here.
 */
export async function hashPassword(plain: string, rounds: number): Promise<string> {
  const hash = await bcrypt.hash(plain, rounds)
  return `$2y$${hash.slice(4)}`
}
