/**
 * Password rules. The hashing itself lives in @vms/core (the seeders hash
 * passwords too). No Nitro imports on purpose, so the rules can be
 * unit-tested alone.
 */
export { bcryptCost, hashPassword, needsRehash, passwordMatches } from '@vms/core'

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
