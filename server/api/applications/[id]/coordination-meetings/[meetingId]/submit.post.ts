export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const meetingId = getRouterParam(event, 'meetingId')
  const body = await readBody(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/applications/${id}/coordination-meetings/${meetingId}/submit`, {
    method: 'POST',
    body,
  })
})
