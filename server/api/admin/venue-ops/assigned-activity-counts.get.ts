import { getQuery } from 'h3'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, '/admin/venue-ops/assigned-activity-counts', {
    query: {
      department: 'venue_ops',
      startDate: String(query.startDate || ''),
      endDate: String(query.endDate || ''),
    },
  })
})
