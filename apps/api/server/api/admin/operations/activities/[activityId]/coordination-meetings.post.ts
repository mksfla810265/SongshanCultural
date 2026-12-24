export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const body = await readBody(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/admin/operations/activities/${activityId}/coordination-meetings`, {
    method: 'POST',
    body,
  })
})
