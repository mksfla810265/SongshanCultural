/**
 * Password hashes, compatible with the Laravel backend (bcrypt, `$2y$`).
 * No Nitro imports on purpose, so the rules can be unit-tested alone.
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

export type ValidationErrors = Record<string, string[]>

/**
 * AuthController::changePassword's rules: current_password required;
 * password required, 8-128 characters, confirmed, different from the current
 * one. Returns the errors by field, or the two passwords when valid.
 */
export function checkPasswordChange(body: unknown):
  | { ok: true; current: string; next: string }
  | { ok: false; errors: ValidationErrors } {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const current = input.current_password
  const next = input.password
  const errors: ValidationErrors = {}

  if (typeof current !== 'string' || current === '') {
    errors.current_password = ['請輸入目前密碼。']
  }
  if (typeof next !== 'string' || next === '') {
    errors.password = ['請輸入新密碼。']
  } else {
    const length = [...next].length
    const problems: string[] = []
    if (length < 8) problems.push('新密碼至少需要 8 碼。')
    if (length > 128) problems.push('新密碼不可超過 128 碼。')
    if (input.password_confirmation !== next) problems.push('兩次輸入的新密碼不一致。')
    if (next === current) problems.push('新密碼不可與目前密碼相同。')
    if (problems.length) errors.password = problems
  }

  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, current: current as string, next: next as string }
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
