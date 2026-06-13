import { readBody } from 'h3'
import { proxyToBackend } from '../../../utils/proxy'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const id = event.context.params?.id

  return proxyToBackend(event, `/admin/staff/${id}`, { method: 'PATCH', body })
})
