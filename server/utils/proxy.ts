import type { H3Event } from 'h3'
import {
  getRequestHeaders,
  readBody,
  getQuery,
  createError,
} from 'h3'
import { useRuntimeConfig } from '#imports'
import { getVmsSession } from './session'

interface ProxyOptions {
  /** Override the HTTP method */
  method?: string
  /** Additional headers to send */
  headers?: Record<string, string>
  /** Override the query parameters */
  query?: Record<string, string>
  /** Override the body */
  body?: unknown
  /** Skip authorization header */
  skipAuth?: boolean
}

/**
 * Proxy a request to the backend API.
 * Forwards method, headers, body, and attaches auth + tracing headers.
 */
export async function proxyToBackend(
  event: H3Event,
  path: string,
  options: ProxyOptions = {},
) {
  const config = useRuntimeConfig()
  const apiBaseUrl = (config.apiBaseUrl as string).replace(/\/+$/, '')
  const url = `${apiBaseUrl}${path}`

  // Determine HTTP method
  const method = options.method ?? event.method

  // Build forwarded headers (strip hop-by-hop headers)
  const incomingHeaders = getRequestHeaders(event)
  const forwardedHeaders: Record<string, string> = {}
  const skipHeaders = new Set([
    'host',
    'connection',
    'keep-alive',
    'transfer-encoding',
    'te',
    'upgrade',
    'proxy-authorization',
    'proxy-connection',
    'cookie',
    // The body is re-serialized by ofetch/undici below, so content-type
    // (boundary) and content-length must NOT be copied from the incoming
    // request — otherwise multipart uploads arrive with a boundary that
    // no longer matches the actual body and PHP sees an empty $_FILES.
    'content-type',
    'content-length',
    // Undici rejects forwarded Expect headers. The backend request body is
    // already buffered and re-serialized here, so the original expectation
    // no longer applies to the proxied request.
    'expect',
  ])
  for (const [key, value] of Object.entries(incomingHeaders)) {
    if (!skipHeaders.has(key.toLowerCase()) && value) {
      forwardedHeaders[key] = Array.isArray(value) ? value.join(', ') : value
    }
  }

  // Attach authorization from session
  if (!options.skipAuth) {
    const token = getVmsSession(event)
    if (token) {
      forwardedHeaders['Authorization'] = `Bearer ${token}`
    }
  }

  // Tracing headers
  forwardedHeaders['X-Request-Id'] = crypto.randomUUID()
  if (event.context.user?.id) {
    forwardedHeaders['X-User-Id'] = String(event.context.user.id)
  }

  // Merge caller-supplied headers
  if (options.headers) {
    Object.assign(forwardedHeaders, options.headers)
  }

  // Read a request body only when the incoming request actually has one.
  // Calling readBody() for a truly empty POST can yield a null-prototype
  // sentinel that Undici cannot serialize, masking the backend 423 as 502.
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
    const response = await $fetch.raw(url, {
      method: method as any,
      headers: forwardedHeaders,
      body: body ?? undefined,
      query,
      // Do not throw on non-2xx so we can forward the status
      ignoreResponseError: true,
    })

    const status = response.status

    // Forward relevant response headers
    const responseHeaders = response.headers
    const headersToForward = [
      'content-type',
      'cache-control',
      'x-total-count',
      'x-page',
      'x-per-page',
      'x-request-id',
    ]
    for (const name of headersToForward) {
      const val = responseHeaders.get(name)
      if (val) {
        event.node.res.setHeader(name, val)
      }
    }

    // If the backend returned an error status, throw a Nitro error
    if (status >= 400) {
      const data = response._data
      throw createError({
        statusCode: status,
        message: (data as any)?.message || `Backend responded with ${status}`,
        data,
      })
    }

    return response._data
  } catch (err: any) {
    // Re-throw H3 errors as-is
    if (err.statusCode) {
      throw err
    }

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
