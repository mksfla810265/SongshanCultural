import { createError, getQuery } from 'h3'
import { proxyToBackend } from '../../../utils/proxy'

export default defineEventHandler((event) => {
  const department = getQuery(event).department
  const requestedDepartment = Array.isArray(department) ? department[0] : department

  if (requestedDepartment && requestedDepartment !== 'operations') {
    throw createError({
      statusCode: 404,
      statusMessage: 'Assignment management is only available for operations',
    })
  }

  return proxyToBackend(event, '/admin/assignments')
})
