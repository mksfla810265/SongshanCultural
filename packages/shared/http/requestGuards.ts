/**
 * Framework-free checks shared by the API (auth middleware, backend proxy) and
 * the page app's /api forwarder, so both apply the same rules.
 * This file has no imports on purpose, so the rules can be unit-tested alone.
 */

const MAX_DECODE_ROUNDS = 3
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/
const MAX_ERROR_TEXT_LENGTH = 500
const MAX_ERROR_FIELDS = 100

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

/**
 * Joins a backend-relative path onto the API base URL.
 * Returns null when the result would leave the API base path or its origin.
 */
export function resolveBackendUrl(apiBaseUrl: string, path: string): string | null {
  const base = apiBaseUrl.replace(/\/+$/, '')
  if (/[?#]/.test(path) || !isCanonicalRequestPath(path)) return null

  let baseUrl: URL
  let target: URL
  try {
    baseUrl = new URL(base)
    target = new URL(`${base}${path}`)
  } catch {
    return null
  }

  const basePath = baseUrl.pathname.replace(/\/+$/, '')
  if (target.origin !== baseUrl.origin || !target.pathname.startsWith(`${basePath}/`)) return null

  return `${base}${path}`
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
 * The caller address to report to the backend.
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

export interface SafeBackendError {
  message: string
  data?: {
    message?: string
    code?: string | number
    errors?: Record<string, string[]>
  }
}

function sanitizeValidationErrors(value: unknown): Record<string, string[]> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined

  const errors: Record<string, string[]> = {}
  for (const [field, messages] of Object.entries(value).slice(0, MAX_ERROR_FIELDS)) {
    const list = (Array.isArray(messages) ? messages : [messages])
      .filter((message): message is string => typeof message === 'string')
      .map((message) => message.slice(0, MAX_ERROR_TEXT_LENGTH))
    if (list.length) errors[field] = list
  }

  return Object.keys(errors).length ? errors : undefined
}

/**
 * Reduces a backend error body to the fields the UI reads (message, code and
 * validation errors). Everything else is dropped: debug responses carry stack
 * traces, file paths, SQL and environment values that must not reach a browser.
 */
export function sanitizeBackendError(status: number, payload: unknown): SafeBackendError {
  const fallback = `Backend responded with ${status}`
  const body = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? payload as Record<string, unknown>
    : {}
  const code = typeof body.code === 'string' || typeof body.code === 'number' ? body.code : undefined

  // A 5xx describes the backend's own failure, never the caller's mistake.
  if (status >= 500) {
    return code === undefined ? { message: fallback } : { message: fallback, data: { code } }
  }

  const message = typeof body.message === 'string' && body.message.trim()
    ? body.message.slice(0, MAX_ERROR_TEXT_LENGTH)
    : undefined
  const errors = sanitizeValidationErrors(body.errors)

  const data: NonNullable<SafeBackendError['data']> = {}
  if (message) data.message = message
  if (code !== undefined) data.code = code
  if (errors) data.errors = errors

  return Object.keys(data).length
    ? { message: message ?? fallback, data }
    : { message: fallback }
}
