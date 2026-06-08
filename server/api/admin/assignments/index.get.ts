import { proxyToBackend } from '../../../utils/proxy'

export default defineEventHandler((event) => {
  return proxyToBackend(event, '/admin/assignments')
})
