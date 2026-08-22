import { getRouterParam, readBody } from 'h3'

export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const meetingId = getRouterParam(event, 'meetingId')
  const body = await readBody(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(
    event,
    `/admin/operations/activities/${activityId}/coordination-meetings/${meetingId}`,
    {
      method: 'PATCH',
      body,
    },
  )
})
