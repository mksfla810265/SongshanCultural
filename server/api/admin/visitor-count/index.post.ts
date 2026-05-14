export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')
  return proxyToBackend(event, '/admin/visitor-count', { method: 'POST', body })
})
