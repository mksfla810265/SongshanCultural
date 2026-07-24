import { proxyToBackend } from '~~/server/utils/proxy'

export default defineEventHandler((event) => {
  const activityId = getRouterParam(event, 'activityId')
  const historyId = getRouterParam(event, 'historyId')

  return proxyToBackend(
    event,
    `/admin/operations/activities/${activityId}/email-history/${historyId}`,
    { method: 'DELETE' },
  )
})
