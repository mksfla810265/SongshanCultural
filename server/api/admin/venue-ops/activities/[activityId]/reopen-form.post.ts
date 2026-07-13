export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  return proxyToBackend(event, `/admin/venue-ops/activities/${activityId}/reopen-form`, {
    method: 'POST',
  })
})
