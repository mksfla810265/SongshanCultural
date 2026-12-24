import { proxyToBackend } from '~~/server/utils/proxy'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')

  return proxyToBackend(event, `/applications/${id}/history`)
})
