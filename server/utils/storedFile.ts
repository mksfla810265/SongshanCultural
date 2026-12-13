import { createError, type H3Event, sendStream, getRouterParam, setHeader } from 'h3'
import { useRuntimeConfig } from '#imports'
import { proxyToBackend } from './proxy'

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

export function absoluteFileUrl(url: string | undefined, apiBaseUrl: string) {
  const backendOrigin = apiBaseUrl.replace(/\/+$/, '').replace(/\/api(?:\/.*)?$/i, '')
  if (!url) return url
  if (/^https?:\/\//i.test(url)) {
    const parsed = new URL(url)
    return `${backendOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`
  }

  return `${backendOrigin}${url.startsWith('/') ? url : `/${url}`}`
}

function contentDisposition(filename: string, disposition: 'inline' | 'attachment') {
  const fallback = filename.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, "'")
  return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`
}

export async function streamStoredFile(event: H3Event, disposition: 'inline' | 'attachment') {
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
  const contentType = payload.mimeType ?? response.headers.get('content-type') ?? (disposition === 'inline' ? 'application/pdf' : 'application/octet-stream')

  setHeader(event, 'Content-Type', contentType)
  setHeader(event, 'Content-Disposition', contentDisposition(filename, disposition))
  setHeader(event, 'Cache-Control', 'no-store')

  return sendStream(event, response.body)
}
