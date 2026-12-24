/**
 * Framework-free checks shared by the API (auth middleware, sessions) and
 * the page app's /api forwarder, so both apply the same rules.
 * This file has no imports on purpose, so the rules can be unit-tested alone.
 */

const MAX_DECODE_ROUNDS = 3
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

/**
 * A segment is unsafe when a URL parser, or a later decoding step, could read
 * it as a parent-directory reference or as an extra path separator.
 */
export function isUnsafePathSegment(segment: string): boolean {
  let current = segment

  for (let round = 0; round <= MAX_DECODE_ROUNDS; round++) {
    if (current === '.' || current === '..') return true
    if (current.includes('/') || current.includes('\\') || CONTROL_CHARS.test(current)) return true

    let decoded: string
    try {
      decoded = decodeURIComponent(current)
    } catch {
      // Malformed encoding in the request itself is refused. After a decoding
      // round it only means the text holds a literal "%", which is harmless.
      return round === 0
    }

    if (decoded === current) return false
    current = decoded
  }

  // Still changing after several rounds: no legitimate identifier does that.
  return true
}

/**
 * True when the path (without query string) reads the same to the router as it
 * would to a URL parser, so both agree on which route is being requested.
 */
export function isCanonicalRequestPath(path: string): boolean {
  return path.startsWith('/') && !path.split('/').some(isUnsafePathSegment)
}

function isPrivateAddress(address: string): boolean {
  if (address.includes(':')) {
    return address === '::1' || /^f[cd]/i.test(address) || /^fe[89ab]/i.test(address)
  }

  const parts = address.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return false

  const [first, second] = parts as [number, number, number, number]
  return first === 10
    || first === 127
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168)
    || (first === 169 && second === 254)
}

/**
 * The caller's address, for sign-in limits, sessions and the audit log.
 *
 * X-Forwarded-For is client-controlled unless a reverse proxy of ours wrote it,
 * so it is only read when the TCP peer is a private address, and then only its
 * last entry: the one appended by the proxy that connected to us.
 */
export function resolveClientIp(
  remoteAddress: string | undefined,
  forwardedFor: string | undefined,
): string | undefined {
  const peer = remoteAddress?.replace(/^::ffff:/i, '')
  if (peer && !isPrivateAddress(peer)) return peer

  const lastHop = forwardedFor?.split(',').pop()?.trim()
  if (lastHop && /^[0-9a-f:.]{2,45}$/i.test(lastHop)) return lastHop

  return peer
}
