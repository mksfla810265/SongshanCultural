import { createError, defineEventHandler, getQuery, getRouterParam } from 'h3'

const writePaths: Record<string, RegExp> = {
  POST: /^(?:equipment|charges|safety|violation|violation\/\d+\/signature)$/,
  PUT: /^violation\/\d+$/,
  DELETE: /^(?:safety\/(?:initial|reinspection)|violation\/\d+)$/,
}

export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId') ?? ''
  const section = getRouterParam(event, 'section') ?? ''

  if (!/^\d+$/.test(activityId) || !writePaths[event.method]?.test(section)) {
    throw createError({ statusCode: 404 })
  }

  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, `/admin/operations/activities/${activityId}/${section}`, {
    query: getQuery(event) as Record<string, string>,
  })
})
