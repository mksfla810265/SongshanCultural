export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const violationId = getRouterParam(event, 'violationId')
  const body = await readBody(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(
    event,
    `/admin/venue-ops/${activityId}/violation/${violationId}/signature`,
    { method: 'POST', body },
  )
})
