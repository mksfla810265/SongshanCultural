export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const section = getRouterParam(event, 'section')
  const { proxyToBackend } = await import('~~/server/utils/proxy')
  return proxyToBackend(event, `/admin/venue-ops/${activityId}/${section}`)
})
