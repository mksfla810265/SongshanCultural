export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const venueId = getRouterParam(event, 'venueId')
  const body = await readBody(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/admin/venue-ops/activities/${activityId}/door-access/venues/${venueId}/extra-entries`, {
    method: 'POST',
    body,
  })
})
