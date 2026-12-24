/**
 * Password hashes (bcrypt, `$2y$`: the prefix existing accounts have).
 * Used by the API (login, change password) and the seeders.
 */
import bcrypt from 'bcryptjs'

const BCRYPT_HASH = /^\$2[aby]\$(\d{2})\$[./A-Za-z0-9]{53}$/

/** Cost of a bcrypt hash, or undefined when the value is not one. */
export function bcryptCost(hash: string): number | undefined {
  const match = BCRYPT_HASH.exec(hash)
  return match ? Number(match[1]) : undefined
}

/** Whether the stored value is a bcrypt hash of this password. */
export async function passwordMatches(plain: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored || bcryptCost(stored) === undefined) return false
  return bcrypt.compare(plain, stored)
}

/** Hash::needsRehash(): the configured cost has changed since the hash was made. */
export function needsRehash(stored: string, rounds: number): boolean {
  return bcryptCost(stored) !== rounds
}

/**
 * bcryptjs writes the `$2b$` prefix; `$2y$` is the same algorithm and what
 * the existing accounts have, so every stored hash looks alike.
 */
export async function hashPassword(plain: string, rounds: number): Promise<string> {
  const hash = await bcrypt.hash(plain, rounds)
  return `$2y$${hash.slice(4)}`
}
