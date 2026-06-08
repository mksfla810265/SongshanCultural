import { readBody } from 'h3'
import { proxyToBackend } from '../../../utils/proxy'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  return proxyToBackend(event, '/admin/assignments', { method: 'POST', body })
})
