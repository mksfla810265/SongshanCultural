import { createError, defineEventHandler, getRequestURL } from 'h3'
import { getVmsSession } from '../utils/session'

export default defineEventHandler(async (event) => {
  const { pathname } = getRequestURL(event)

  if (!pathname.startsWith('/api/')) {
    return
  }

  if (pathname === '/api/admin/case-closure' || pathname.startsWith('/api/admin/case-closure/')) {
    throw createError({
      statusCode: 404,
      message: 'Case closure module has been removed.',
    })
  }

  const publicPaths = ['/api/auth/login']
  if (publicPaths.some((path) => pathname === path)) {
    return
  }

  const token = getVmsSession(event)
  if (!token) {
    throw createError({
      statusCode: 401,
      message: 'Unauthorized.',
    })
  }

  try {
    const payloadBase64 = token.split('.')[1]
    if (!payloadBase64) {
      throw new Error('Malformed token')
    }

    const payload = JSON.parse(
      Buffer.from(payloadBase64, 'base64url').toString('utf-8'),
    )

    event.context.user = {
      id: payload.sub ?? payload.userId ?? payload.id,
      email: payload.email,
      role: payload.role,
      roles: payload.roles ?? (payload.role ? [payload.role] : []),
      name: payload.name,
    }
  } catch {
    event.context.user = { id: 'unknown' }
  }
})
