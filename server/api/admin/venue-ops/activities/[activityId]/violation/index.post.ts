export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const body = await readBody(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/admin/venue-ops/${activityId}/violation`, {
    method: 'POST',
    body,
  })
})
