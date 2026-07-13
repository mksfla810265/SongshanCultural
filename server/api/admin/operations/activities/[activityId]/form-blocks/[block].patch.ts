import { proxyToBackend } from '~~/server/utils/proxy'

export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const block = getRouterParam(event, 'block')
  const body = await readBody(event)

  return proxyToBackend(
    event,
    `/admin/operations/activities/${activityId}/form-blocks/${encodeURIComponent(block || '')}`,
    {
      method: 'PATCH',
      body,
    },
  )
})
