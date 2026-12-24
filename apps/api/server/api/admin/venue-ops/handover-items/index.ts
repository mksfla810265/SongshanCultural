import { getQuery, readBody } from 'h3'
import { proxyToBackend } from '~~/server/utils/proxy'

export default defineEventHandler(async (event) => {
  const backendPath = '/admin/venue-ops/handover-items'

  if (event.method === 'GET') {
    return proxyToBackend(event, backendPath, {
      query: getQuery(event) as Record<string, string>,
    })
  }

  return proxyToBackend(event, backendPath, {
    method: event.method,
    body: await readBody(event),
  })
})
