import { readBody } from 'h3'
import { proxyToBackend } from '~~/server/utils/proxy'

export default defineEventHandler(async (event) => {
  const applicationId = getRouterParam(event, 'applicationId')
  const body = await readBody(event)

  return proxyToBackend(event, `/admin/assignments/${applicationId}/applicant-credentials`, {
    method: 'POST',
    body,
  })
})
