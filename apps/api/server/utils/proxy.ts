import type { H3Event } from 'h3'
import {
  getRequestHeaders,
  readBody,
  getQuery,
  createError,
} from 'h3'
import { useRuntimeConfig } from '#imports'
import { mintLaravelToken } from './laravelToken'
import type { Session } from './session'
import { resolveBackendUrl, resolveClientIp, sanitizeBackendError } from '#shared/http/requestGuards'

interface ProxyOptions {
  /** Override the HTTP method */
  method?: string
  /** Additional headers to send */
  headers?: Record<string, string>
  /** Override the query parameters */
  query?: Record<string, unknown>
  /** Override the body */
  body?: unknown
  /** Skip authorization header */
  skipAuth?: boolean
}

/**
 * The only browser headers passed on to the backend. Everything else is either
 * rebuilt here (authorization, tracing, client address) or dropped, so a caller
 * cannot hand the backend headers it would treat as coming from this server
 * (X-User-Id, X-Forwarded-*, X-HTTP-Method-Override, Authorization, ...).
 */
const FORWARDED_REQUEST_HEADERS = ['accept', 'accept-language', 'user-agent'] as const

function buildBackendHeaders(event: H3Event, options: ProxyOptions) {
  const incomingHeaders = getRequestHeaders(event)
  const headers: Record<string, string> = {}

  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = incomingHeaders[name]
    if (value) headers[name] = value
  }

  // The backend authenticates the signed-in user by a short-lived token made
  // here for this one call (see laravelToken.ts).
  const session = event.context.session as Session | null | undefined
  if (!options.skipAuth && session) {
    const secret = String(useRuntimeConfig().laravelJwtSecret || '')
    headers['Authorization'] = `Bearer ${mintLaravelToken(session.user.id, secret)}`
  }

  // Tracing headers.
  headers['X-Request-Id'] = crypto.randomUUID()
  if (session) {
    headers['X-User-Id'] = String(session.user.id)
  }

  const clientIp = resolveClientIp(
    event.node.req.socket?.remoteAddress,
    incomingHeaders['x-forwarded-for'],
  )
  if (clientIp) {
    headers['X-Forwarded-For'] = clientIp
  }

  // Merge caller-supplied headers
  if (options.headers) {
    Object.assign(headers, options.headers)
  }

  return headers
}

/** Builds the H3 error returned to the browser for a backend error response. */
export function toBackendError(status: number, payload: unknown) {
  const { message, data } = sanitizeBackendError(status, payload)
  return createError({ statusCode: status, message, data })
}

/**
 * Send a request to the backend API and return the raw response, whatever its
 * status. Attaches auth + tracing headers; throws only when the path is not a
 * valid backend path (400) or the backend cannot be reached (502).
 */
export async function sendToBackend(
  event: H3Event,
  path: string,
  options: ProxyOptions = {},
) {
  const config = useRuntimeConfig()
  const url = resolveBackendUrl(config.apiBaseUrl as string, path)
  if (!url) {
    throw createError({ statusCode: 400, message: 'Bad request path.' })
  }

  // Determine HTTP method
  const method = options.method ?? event.method
  const headers = buildBackendHeaders(event, options)
  // The backend writes its own audit_logs entry for writes it handles.
  event.context.handledByBackend = true

  // Read a request body only when the incoming request actually has one.
  // Calling readBody() for a truly empty POST can yield a null-prototype
  // sentinel that Undici cannot serialize, masking the backend 423 as 502.
  // The body is re-serialized by ofetch/undici, which also sets the matching
  // content-type (multipart boundary included) and content-length.
  const incomingHeaders = getRequestHeaders(event)
  let body: unknown = options.body
  const incomingContentLength = Number(incomingHeaders['content-length'] ?? 0)
  const incomingHasBody = incomingContentLength > 0 || Boolean(incomingHeaders['transfer-encoding'])
  if (
    body === undefined
    && !['GET', 'HEAD'].includes(method.toUpperCase())
    && incomingHasBody
  ) {
    try {
      body = await readBody(event)
    } catch {
      // no body — that's fine
    }
  }

  // Build query params
  const query = options.query ?? (method.toUpperCase() === 'GET' ? getQuery(event) : undefined)

  try {
    return await $fetch.raw(url, {
      method: method as any,
      headers,
      body: body ?? undefined,
      query,
      // Do not throw on non-2xx so the caller can forward the status
      ignoreResponseError: true,
    })
  } catch (err: any) {
    // Network / unexpected errors
    const cause = err?.cause instanceof Error
      ? `${err.cause.name}: ${err.cause.message}${err.cause.cause instanceof Error ? ` (${err.cause.cause.name}: ${err.cause.cause.message})` : ''}`
      : err?.cause
    console.error('[proxy] Backend request failed:', err.message, cause || '')
    throw createError({
      statusCode: 502,
      message: 'Backend service unavailable',
    })
  }
}

/**
 * Proxy a request to the backend API.
 * Forwards method and body, attaches auth + tracing headers, and relays the
 * backend's status. Error bodies are reduced to message / code / errors.
 */
export async function proxyToBackend(
  event: H3Event,
  path: string,
  options: ProxyOptions = {},
) {
  const response = await sendToBackend(event, path, options)
  const status = response.status

  // Forward relevant response headers
  const headersToForward = [
    'content-type',
    'cache-control',
    'x-total-count',
    'x-page',
    'x-per-page',
    'x-request-id',
  ]
  for (const name of headersToForward) {
    const val = response.headers.get(name)
    if (val) {
      event.node.res.setHeader(name, val)
    }
  }

  // If the backend returned an error status, throw a Nitro error
  if (status >= 400) {
    if (status >= 500) {
      // The detail is withheld from the browser, so keep a trace of it here.
      const detail = (response._data as any)?.message
      console.error(
        `[proxy] Backend ${status} for ${options.method ?? event.method} ${path}`,
        typeof detail === 'string' ? detail.slice(0, 500) : '',
      )
    }
    throw toBackendError(status, response._data)
  }

  return response._data
}
