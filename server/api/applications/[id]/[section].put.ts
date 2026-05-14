export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const section = getRouterParam(event, 'section')
  const body = await readBody(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')
  return proxyToBackend(event, `/applications/${id}/${section}`, { method: 'PUT', body })
})
