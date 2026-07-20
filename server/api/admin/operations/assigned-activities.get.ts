export default defineEventHandler(async (event) => {
  const { proxyToBackend } = await import('~~/server/utils/proxy')

  return proxyToBackend(event, '/admin/operations/assigned-activities', {
    query: {
      department: 'operations',
    },
  })
})
