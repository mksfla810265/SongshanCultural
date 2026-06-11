import { getRouterParam } from 'h3'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/applications/${id}/coordination-meeting`)
})
