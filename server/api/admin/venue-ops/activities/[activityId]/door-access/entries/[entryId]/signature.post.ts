export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const entryId = getRouterParam(event, 'entryId')
  const body = await readBody(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/admin/venue-ops/activities/${activityId}/door-access/entries/${entryId}/signature`, {
    method: 'POST',
    body,
  })
})
