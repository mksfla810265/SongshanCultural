export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const violationId = getRouterParam(event, 'violationId')
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/admin/venue-ops/${activityId}/violation/${violationId}`, {
    method: 'DELETE',
  })
})
