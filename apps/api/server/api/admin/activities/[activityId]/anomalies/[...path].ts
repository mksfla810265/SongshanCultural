import { getQuery, getRouterParam, readBody } from 'h3'
import { proxyToBackend } from '~~/server/utils/proxy'

export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId') || ''
  const path = getRouterParam(event, 'path') || ''
  const backendPath = `/admin/activities/${activityId}/anomalies${path ? `/${path}` : ''}`

  if (event.method === 'GET') {
    return proxyToBackend(event, backendPath, { query: getQuery(event) as Record<string, string> })
  }

  return proxyToBackend(event, backendPath, {
    method: event.method,
    body: await readBody(event),
  })
})
