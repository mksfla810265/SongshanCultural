import { getQuery } from 'h3'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, '/admin/venue-ops/assigned-activities', {
    query: {
      department: 'venue_ops',
      date: String(query.date || ''),
    },
  })
})
