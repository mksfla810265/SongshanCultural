import { defineEventHandler, readBody } from 'h3'
import { proxyToBackend } from '../../utils/proxy'
import { clearVmsSession } from '../../utils/session'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const result = await proxyToBackend(event, '/auth/change-password', {
    method: 'POST',
    body,
  })

  clearVmsSession(event)

  return result
})
