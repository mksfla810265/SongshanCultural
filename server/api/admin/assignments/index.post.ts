import { createError, readBody } from 'h3'
import { proxyToBackend } from '../../../utils/proxy'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  if (body?.department !== 'operations') {
    throw createError({
      statusCode: 404,
      statusMessage: 'Assignment management is only available for operations',
    })
  }

  return proxyToBackend(event, '/admin/assignments', { method: 'POST', body })
})
