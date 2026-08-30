import { defineEventHandler, getRouterParam } from 'h3'
import { useRuntimeConfig } from '#imports'
import { proxyToBackend } from '../../utils/proxy'

interface FilePayload {
  id?: string
  fileId?: string
  filename?: string
  name?: string
  size?: number
  mimeType?: string
  url?: string
  downloadUrl?: string
  uploadedAt?: string
  missing?: boolean
}

function absoluteFileUrl(url: string | undefined, apiBaseUrl: string) {
  const backendOrigin = apiBaseUrl.replace(/\/+$/, '').replace(/\/api(?:\/.*)?$/i, '')
  if (!url) return url
  if (/^https?:\/\//i.test(url)) {
    const parsed = new URL(url)
    return `${backendOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`
  }

  return `${backendOrigin}${url.startsWith('/') ? url : `/${url}`}`
}

export default defineEventHandler(async (event) => {
  const fileId = getRouterParam(event, 'fileId') || ''
  const payload = await proxyToBackend(event, `/files/${fileId}`) as FilePayload
  const apiBaseUrl = useRuntimeConfig().apiBaseUrl as string

  return {
    ...payload,
    name: payload.name ?? payload.filename ?? payload.id ?? payload.fileId,
    url: absoluteFileUrl(payload.url, apiBaseUrl),
    downloadUrl: payload.missing ? undefined : `/api/files/${payload.id ?? payload.fileId ?? fileId}/download`,
  }
})
