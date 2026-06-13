import { getQuery } from 'h3'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, '/admin/operations/assigned-activity-total', {
    query: {
      department: 'operations',
      startDate: String(query.startDate || ''),
    },
  })
})
