export default defineEventHandler(async (event) => {
  const path = getRouterParam(event, 'path') || ''
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  if (event.method === 'GET') {
    const query = getQuery(event)
    return proxyToBackend(event, `/admin/case-closure/${path}`, { query })
  }

  const body = await readBody(event)
  return proxyToBackend(event, `/admin/case-closure/${path}`, { method: event.method, body })
})
