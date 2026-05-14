export default defineEventHandler(async (event) => {
  const { proxyToBackend } = await import('~~/server/utils/proxy')
  const body = await readBody(event)
  return proxyToBackend(event, '/admin/venue-ops/schedule', { method: 'POST', body })
})
