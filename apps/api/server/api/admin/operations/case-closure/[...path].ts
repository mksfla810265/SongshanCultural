import { getRouterParam, readBody } from 'h3'

export default defineEventHandler(async (event) => {
  const path = getRouterParam(event, 'path') || ''
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  if (event.method === 'GET') {
    return proxyToBackend(event, `/admin/operations/case-closure/${path}`)
  }

  const body = await readBody(event)
  return proxyToBackend(event, `/admin/operations/case-closure/${path}`, { method: event.method, body })
})
