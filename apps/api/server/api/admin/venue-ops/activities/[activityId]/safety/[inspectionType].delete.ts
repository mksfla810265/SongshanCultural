export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const inspectionType = getRouterParam(event, 'inspectionType')
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/admin/venue-ops/${activityId}/safety/${inspectionType}`, {
    method: 'DELETE',
    query: getQuery(event) as Record<string, string>,
  })
})
