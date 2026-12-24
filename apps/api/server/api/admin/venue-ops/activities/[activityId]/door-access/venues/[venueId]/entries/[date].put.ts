export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const venueId = getRouterParam(event, 'venueId')
  const date = getRouterParam(event, 'date')
  const body = await readBody(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/admin/venue-ops/activities/${activityId}/door-access/venues/${venueId}/entries/${date}`, {
    method: 'PUT',
    body,
  })
})
