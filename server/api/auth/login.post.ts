import { defineEventHandler, readBody, createError } from 'h3'
import { proxyToBackend } from '../../utils/proxy'
import { setVmsSession } from '../../utils/session'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ account?: string; password?: string }>(event)

  if (!body?.account || !body?.password) {
    throw createError({
      statusCode: 400,
      message: '請輸入帳號和密碼',
    })
  }

  // Proxy to backend login endpoint (skip auth since user is not logged in yet)
  const result = await proxyToBackend(event, '/auth/login', {
    method: 'POST',
    body: { account: body.account, password: body.password },
    skipAuth: true,
  })

  const data = result as Record<string, any>

  // Extract token from backend response
  const token = data.token ?? data.accessToken ?? data.access_token
  if (!token) {
    throw createError({
      statusCode: 502,
      message: '後端回應缺少認證 Token',
    })
  }

  // Set session cookie
  const maxAge = data.expiresIn ?? data.expires_in ?? undefined
  setVmsSession(event, token, maxAge)

  // Return user data without sensitive fields
  const { password, token: _t, accessToken, access_token, ...userData } =
    data.user ?? data

  return {
    user: {
      id: userData.id ?? userData.userId,
      account: userData.account,
      email: userData.email,
      name: userData.name,
      role: userData.role,
      roles: userData.roles ?? (userData.role ? [userData.role] : []),
      phone: userData.phone ?? null,
      requiresPasswordChange: Boolean(userData.requiresPasswordChange),
      ...(!userData.id && !userData.userId ? {} : {}),
    },
  }
})
