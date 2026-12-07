import { assertMethod, defineEventHandler } from 'h3'

export default defineEventHandler(async (event) => {
  assertMethod(event, 'GET', true)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, '/admin/operations/activity-search')
})
