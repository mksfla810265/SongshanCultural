/**
 * Short-lived tokens for the Laravel backend, which still serves the routes
 * not yet moved here. The user signs in to this API; when a request is passed
 * on, the backend gets a token it accepts as that user (tymon/jwt-auth: HS256
 * with its JWT_SECRET). Remove with the backend.
 *
 * No Nitro imports on purpose, so the format can be unit-tested alone.
 */
import { createHash, createHmac, randomBytes } from 'node:crypto'

/** jwt-auth's lock_subject: sha1 of the user model class, checked on every request. */
const SUBJECT_MODEL_HASH = createHash('sha1').update('App\\Models\\User').digest('hex')

/** Long enough for one backend call; the token never leaves this server. */
const LIFETIME_SECONDS = 300

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url')
}

export function mintLaravelToken(userId: number | string, secret: string, now = Date.now()): string {
  if (!secret) throw new Error('LARAVEL_JWT_SECRET is not set.')

  const issuedAt = Math.floor(now / 1000)
  const header = { typ: 'JWT', alg: 'HS256' }
  const payload = {
    // jwt-auth's required claims: iss, iat, exp, nbf, sub, jti.
    iss: 'vms-api',
    // Set slightly in the past: jwt-auth rejects iat/nbf in the future and
    // the backend may run on a host whose clock is a little behind.
    iat: issuedAt - 30,
    nbf: issuedAt - 30,
    exp: issuedAt + LIFETIME_SECONDS,
    jti: randomBytes(16).toString('hex'),
    sub: String(userId),
    prv: SUBJECT_MODEL_HASH,
  }

  const unsigned = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`
  const signature = createHmac('sha256', secret).update(unsigned).digest('base64url')
  return `${unsigned}.${signature}`
}
