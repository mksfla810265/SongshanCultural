import { proxyToBackend } from '~~/server/utils/proxy'

export default defineEventHandler((event) => {
  const activityId = getRouterParam(event, 'activityId')

  return proxyToBackend(event, `/admin/operations/activities/${activityId}/email-history`, {
    method: 'POST',
    body: {},
  })
})
