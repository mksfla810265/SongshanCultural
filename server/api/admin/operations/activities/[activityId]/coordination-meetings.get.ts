export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/admin/operations/activities/${activityId}/coordination-meetings`)
})
