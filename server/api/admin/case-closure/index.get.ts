export default defineEventHandler(async (event) => {
  const { proxyToBackend } = await import('~~/server/utils/proxy')
  const query = getQuery(event)

  return proxyToBackend(event, '/admin/case-closure', { query })
})
