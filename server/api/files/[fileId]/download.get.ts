import { createError, defineEventHandler, getRouterParam, setHeader } from 'h3'
import { useRuntimeConfig } from '#imports'
import { proxyToBackend } from '../../../utils/proxy'

interface FilePayload {
  id?: string
  fileId?: string
  filename?: string
  name?: string
  mimeType?: string
  url?: string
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

function contentDisposition(filename: string) {
  const fallback = filename.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, "'")
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`
}

export default defineEventHandler(async (event) => {
  const fileId = getRouterParam(event, 'fileId') || ''
  const payload = await proxyToBackend(event, `/files/${fileId}`) as FilePayload
  const apiBaseUrl = useRuntimeConfig().apiBaseUrl as string
  const fileUrl = absoluteFileUrl(payload.url, apiBaseUrl)

  if (payload.missing) {
    throw createError({ statusCode: 404, message: '已超過結案兩個月後，資料已被刪除' })
  }

  if (!fileUrl) {
    throw createError({
      statusCode: 404,
      message: '檔案網址不存在',
    })
  }

  const response = await $fetch.raw<ArrayBuffer>(fileUrl, {
    responseType: 'arrayBuffer',
    ignoreResponseError: true,
  })

  if (response.status >= 400) {
    throw createError({
      statusCode: response.status,
      message: '下載檔案失敗',
    })
  }

  const filename = payload.name ?? payload.filename ?? `${payload.id ?? payload.fileId ?? fileId}.pdf`
  const contentType = payload.mimeType ?? response.headers.get('content-type') ?? 'application/octet-stream'

  setHeader(event, 'Content-Type', contentType)
  setHeader(event, 'Content-Disposition', contentDisposition(filename))
  setHeader(event, 'Cache-Control', 'no-store')

  return Buffer.from(response._data)
})
