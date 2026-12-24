import { defineEventHandler, getRouterParam } from 'h3'
import { proxyToBackend } from '../../../utils/proxy'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  return await proxyToBackend(event, `/applications/${id}/violations`)
})
