import { proxyToBackend } from '~~/server/utils/proxy'

export default defineEventHandler((event) => {
  const activityId = getRouterParam(event, 'activityId')

  return proxyToBackend(event, `/admin/venue-ops/activities/${activityId}/applicant-password`, {
    method: 'POST',
    body: {},
  })
})
