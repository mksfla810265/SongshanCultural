/**
 * The signed-in user and the account rules applied to every request, ported
 * from the Laravel backend (User::roleList, AuthController::userPayload,
 * EnsureActiveUser). No Nitro imports on purpose, so the rules can be
 * unit-tested alone.
 */

export interface SessionUser {
  id: number
  name: string
  account: string
  email: string | null
  phone: string | null
  role: string
  roles: string[]
  isActive: boolean
  mustChangePassword: boolean
}

/** User::roleList(): the primary role first, then the extra roles, without repeats. */
export function roleList(role: string | null | undefined, roles: unknown): string[] {
  const extra = Array.isArray(roles) ? roles.filter((item): item is string => typeof item === 'string') : []
  return [...new Set([role, ...extra].filter((item): item is string => Boolean(item)))]
}

/** AuthController::userPayload(): what the browser gets about the signed-in user. */
export function userPayload(user: SessionUser) {
  return {
    id: String(user.id),
    account: user.account,
    email: user.email,
    name: user.name,
    role: user.role,
    roles: user.roles,
    phone: user.phone,
    mustChangePassword: user.mustChangePassword,
  }
}

export interface AccessRefusal {
  status: number
  message: string
  code?: string
}

/** Requests a user who must change the password may still make. */
const PASSWORD_CHANGE_PATHS = new Set(['/api/auth/session', '/api/auth/logout', '/api/auth/change-password'])

/**
 * EnsureActiveUser: whether a signed-in user may make this request.
 * `activityClosed` is whether the user is an applicant whose activity has
 * been closed; callers only need to work it out for applicants.
 */
export function refuseAccess(path: string, user: SessionUser, activityClosed: boolean): AccessRefusal | undefined {
  if (!user.isActive) {
    return { status: 403, message: '帳號已停用' }
  }
  if (activityClosed && path !== '/api/auth/logout') {
    return { status: 423, message: '此活動已結案，活動單位帳號目前無法使用。', code: 'ACTIVITY_CLOSED' }
  }
  if (user.mustChangePassword && !PASSWORD_CHANGE_PATHS.has(path)) {
    return { status: 403, message: '請先修改密碼後再繼續使用系統。', code: 'PASSWORD_CHANGE_REQUIRED' }
  }
  return undefined
}

/** Roles::expand(): department names stand for their roles. */
const DEPARTMENT_ROLES: Record<string, string[]> = {
  operations: ['operations_manager', 'operations_staff'],
  venue_ops: ['venue_ops'],
  security: ['security'],
  electrical: ['electrical'],
  business: ['business_staff'],
}

/** RoleMiddleware: admin always passes; departments expand to their roles. */
export function hasAnyRole(user: Pick<SessionUser, 'roles'>, allowed: readonly string[]): boolean {
  const expanded = new Set(['admin', ...allowed.flatMap((role) => DEPARTMENT_ROLES[role] ?? [role])])
  return user.roles.some((role) => expanded.has(role))
}
