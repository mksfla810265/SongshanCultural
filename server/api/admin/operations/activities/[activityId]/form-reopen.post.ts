import { proxyToBackend } from '~~/server/utils/proxy'

export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const body = await readBody(event)

  return proxyToBackend(event, `/admin/operations/activities/${activityId}/form-reopen`, {
    method: 'POST',
    body,
  })
})
