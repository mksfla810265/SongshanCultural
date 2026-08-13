import { proxyToBackend } from '~~/server/utils/proxy'

export default defineEventHandler((event) => {
  const applicationId = getRouterParam(event, 'applicationId')

  return proxyToBackend(event, `/admin/activity-units/${applicationId}`, {
    method: 'DELETE',
  })
})
