export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const entryId = getRouterParam(event, 'entryId')
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/admin/venue-ops/activities/${activityId}/door-access/entries/${entryId}/reset`, {
    method: 'POST',
  })
})
