import { createError, type H3Event, sendStream, getRouterParam, removeResponseHeader, setHeader } from 'h3'
import { useRuntimeConfig } from '#imports'
import { proxyToBackend } from './proxy'
import { ALLOWED_UPLOAD_MIME_TYPES } from './uploadValidation'

export interface FilePayload {
  id?: string
  fileId?: string
  filename?: string
  name?: string
  mimeType?: string
  size?: number
  uploadedAt?: string
  url?: string
  missing?: boolean
}

type Disposition = 'inline' | 'attachment'

/**
 * Types a browser may render in place on this origin. Anything that can carry
 * script (HTML, SVG, XML, ...) is deliberately absent and is sent as a download.
 */
const INLINE_SAFE_TYPES: ReadonlySet<string> = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
])

export function absoluteFileUrl(url: string | undefined, apiBaseUrl: string) {
  const backendOrigin = apiBaseUrl.replace(/\/+$/, '').replace(/\/api(?:\/.*)?$/i, '')
  if (!url) return url
  if (/^https?:\/\//i.test(url)) {
    const parsed = new URL(url)
    return `${backendOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`
  }

  return `${backendOrigin}${url.startsWith('/') ? url : `/${url}`}`
}

function contentDisposition(filename: string, disposition: Disposition) {
  const fallback = filename.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, "'")
  return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`
}

function normalizeMimeType(value: string | null | undefined) {
  return value?.split(';')[0]?.trim().toLowerCase() || undefined
}

/**
 * The stored MIME type is metadata, not a guarantee about the bytes, so it only
 * decides how the file is delivered when it is a type this system accepts.
 */
function resolveDelivery(requested: Disposition, storedType: string | undefined) {
  if (!storedType) {
    return {
      disposition: requested,
      contentType: requested === 'inline' ? 'application/pdf' : 'application/octet-stream',
    }
  }

  if (!ALLOWED_UPLOAD_MIME_TYPES.has(storedType)) {
    return { disposition: 'attachment' as const, contentType: 'application/octet-stream' }
  }

  return {
    disposition: requested === 'inline' && INLINE_SAFE_TYPES.has(storedType) ? requested : 'attachment' as const,
    contentType: storedType,
  }
}

export async function streamStoredFile(event: H3Event, requested: Disposition) {
  const fileId = getRouterParam(event, 'fileId') || ''
  const payload = await proxyToBackend(event, `/files/${fileId}`) as FilePayload
  const apiBaseUrl = useRuntimeConfig().apiBaseUrl as string
  const fileUrl = absoluteFileUrl(payload.url, apiBaseUrl)

  if (payload.missing) {
    throw createError({ statusCode: 404, message: '檔案已無法取得' })
  }

  if (!fileUrl) {
    throw createError({ statusCode: 404, message: '檔案不存在' })
  }

  const response = await fetch(fileUrl)

  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw createError({ statusCode: response.ok ? 502 : response.status, message: '讀取檔案失敗' })
  }

  const filename = payload.name ?? payload.filename ?? `${payload.id ?? payload.fileId ?? fileId}.pdf`
  const { disposition, contentType } = resolveDelivery(
    requested,
    normalizeMimeType(payload.mimeType ?? response.headers.get('content-type')),
  )

  setHeader(event, 'Content-Type', contentType)
  setHeader(event, 'Content-Disposition', contentDisposition(filename, disposition))
  setHeader(event, 'Cache-Control', 'no-store')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')

  if (contentType === 'application/pdf' && disposition === 'inline') {
    // Browser PDF viewers refuse to load inside a sandboxed or locked-down
    // document, so an inline PDF is the one response sent without a CSP.
    removeResponseHeader(event, 'Content-Security-Policy')
  } else {
    // Stored files are data: never let one run script or load anything here.
    setHeader(event, 'Content-Security-Policy', "default-src 'none'; sandbox")
  }

  return sendStream(event, response.body)
}
