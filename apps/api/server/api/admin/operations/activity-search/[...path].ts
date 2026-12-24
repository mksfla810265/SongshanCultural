import { assertMethod, createError, defineEventHandler, getRouterParam } from 'h3'

const searchReadPath = /^\d+(?:\/(?:handover|door-access|anomalies|venue-power-supplies|sections\/(?:power|charges|equipment|safety|violation)|application-sections\/(?:personnel|electricity)))?$/

export default defineEventHandler(async (event) => {
  assertMethod(event, 'GET', true)
  const path = getRouterParam(event, 'path') ?? ''
  if (!searchReadPath.test(path)) {
    throw createError({ statusCode: 404 })
  }

  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/admin/operations/activity-search/${path}`)
})
