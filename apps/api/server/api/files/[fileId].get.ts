import { defineEventHandler, getRouterParam } from 'h3'
import { useRuntimeConfig } from '#imports'
import { proxyToBackend } from '../../utils/proxy'

import { absoluteFileUrl, type FilePayload } from '~~/server/utils/storedFile'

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
