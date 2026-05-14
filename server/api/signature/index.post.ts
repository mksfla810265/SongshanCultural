export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')
  return proxyToBackend(event, '/signature', { method: 'POST', body })
})
