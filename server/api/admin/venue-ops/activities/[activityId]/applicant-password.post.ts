import { readBody } from 'h3'
import { proxyToBackend } from '~~/server/utils/proxy'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const activityId = getRouterParam(event, 'activityId')

  return proxyToBackend(event, `/admin/venue-ops/activities/${activityId}/applicant-password`, {
    method: 'POST',
    body,
  })
})
