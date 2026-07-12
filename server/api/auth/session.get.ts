import { defineEventHandler, createError } from 'h3'
import { getVmsSession } from '../../utils/session'
import { proxyToBackend } from '../../utils/proxy'

export default defineEventHandler(async (event) => {
  const token = getVmsSession(event)
  if (!token) {
    throw createError({
      statusCode: 401,
      message: '未登入',
    })
  }

  // Validate session with backend
  const data = await proxyToBackend(event, '/auth/session')

  const result = data as Record<string, any>

  return {
    user: {
      id: result.user?.id ?? result.id,
      account: result.user?.account ?? result.account,
      email: result.user?.email ?? result.email,
      name: result.user?.name ?? result.name,
      role: result.user?.role ?? result.role,
      roles: result.user?.roles ?? result.roles ?? (result.user?.role ?? result.role ? [result.user?.role ?? result.role] : []),
      phone: result.user?.phone ?? result.phone ?? null,
      requiresPasswordChange: Boolean(result.user?.requiresPasswordChange ?? result.requiresPasswordChange),
    },
  }
})
