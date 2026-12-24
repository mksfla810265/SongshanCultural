export default defineEventHandler(async (event) => {
  const type = getRouterParam(event, 'type')
  const query = getQuery(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')
  return proxyToBackend(event, `/export/${type}`, { query })
})
