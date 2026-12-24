import {
  createError,
  defineEventHandler,
  getRequestHeader,
  getRequestHeaders,
  getRequestWebStream,
  removeResponseHeader,
  sendProxy,
} from 'h3'
import { useRuntimeConfig } from '#imports'
import { isCanonicalRequestPath, resolveClientIp } from '#shared/http/requestGuards'

/**
 * Forwards /api/** to the API process (apps/api).
 *
 * In production the reverse proxy sends /api straight to the API, so this
 * route only carries development traffic and the calls the page app makes
 * while rendering on the server. It must still be safe when it is the only
 * hop in front of the API.
 */

// Hop-by-hop headers, plus the ones rebuilt below. accept-encoding is dropped
// so the API answers uncompressed: fetch would decode a compressed body while
// the original content-encoding header was still being passed on.
const DROPPED_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'expect',
  'accept-encoding',
  'x-forwarded-for',
])

export default defineEventHandler((event) => {
  const path = event.path.split('?')[0] || '/'
  if (!isCanonicalRequestPath(path)) {
    throw createError({ statusCode: 400, message: 'Bad request path.' })
  }

  const origin = new URL(useRuntimeConfig(event).apiOrigin as string).origin
  const target = `${origin}${event.path}`

  const headers: Record<string, string> = {}
  for (const [name, value] of Object.entries(getRequestHeaders(event))) {
    if (value !== undefined && !DROPPED_REQUEST_HEADERS.has(name)) headers[name] = value
  }

  // The API sees this process as its TCP peer, a private address, so it reads
  // the last X-Forwarded-For entry as the caller. Resolve the caller here by
  // the same rule and pass on only that, never what the client sent.
  const clientIp = resolveClientIp(
    event.node.req.socket?.remoteAddress,
    getRequestHeader(event, 'x-forwarded-for'),
  )
  if (clientIp) headers['x-forwarded-for'] = clientIp

  const hasBody = !['GET', 'HEAD'].includes(event.method)
  return sendProxy(event, target, {
    headers,
    fetchOptions: {
      method: event.method,
      // Streamed, so an upload is not held in this process's memory.
      body: hasBody ? getRequestWebStream(event) : undefined,
      duplex: hasBody ? 'half' : undefined,
      redirect: 'manual',
    } as RequestInit,
    // The API's headers replace this app's /api route rules, including the
    // absence of a CSP: an inline PDF is sent without one so the browser's
    // viewer can load in the preview frame.
    onResponse(event, response) {
      if (!response.headers.has('content-security-policy')) {
        removeResponseHeader(event, 'Content-Security-Policy')
      }
    },
  })
})
