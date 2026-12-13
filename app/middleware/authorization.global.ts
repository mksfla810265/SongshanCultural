import { PERMISSION_MAP, type PermissionKey } from '~~/shared/constants/roles'
import { ACTIVITY_SEARCH_PATHS } from '~~/shared/constants/activity-search'

interface ProtectedRoute {
  prefix: string
  permission: PermissionKey
  areaLabel: string
}

const protectedRoutes: ProtectedRoute[] = [
  { prefix: '/admin/operations/assignments', permission: 'operations:approve', areaLabel: '活動指派' },
  { prefix: '/admin/operations/file-download', permission: 'operations:approve', areaLabel: '檔案下載' },
  { prefix: '/admin/operations/accounts', permission: 'admin:read', areaLabel: '帳號管理' },
  { prefix: '/admin/venue-ops/accounts', permission: 'admin:read', areaLabel: '帳號管理' },
  { prefix: '/admin/security/accounts', permission: 'admin:read', areaLabel: '帳號管理' },
  { prefix: '/admin/electrical/accounts', permission: 'admin:read', areaLabel: '帳號管理' },
  { prefix: '/admin/business/accounts', permission: 'admin:read', areaLabel: '帳號管理' },
  { prefix: '/admin/business/verify', permission: 'activity-units:read', areaLabel: '活動單位申請與查詢' },
  { prefix: ACTIVITY_SEARCH_PATHS.operations, permission: 'operations:read', areaLabel: '活動查詢' },
  { prefix: ACTIVITY_SEARCH_PATHS.business, permission: 'business:read', areaLabel: '活動查詢' },
  { prefix: ACTIVITY_SEARCH_PATHS.admin, permission: 'admin:read', areaLabel: '活動查詢' },
  { prefix: '/admin/operations', permission: 'operations:read', areaLabel: '維運作業' },
  { prefix: '/admin/venue-ops', permission: 'venue-ops:read', areaLabel: '場務作業' },
  { prefix: '/admin/security', permission: 'security:read', areaLabel: '保全作業' },
  { prefix: '/admin/electrical', permission: 'electrical:read', areaLabel: '機電作業' },
  { prefix: '/admin/business', permission: 'business:read', areaLabel: '業務作業' },
  { prefix: '/admin/visitor-count', permission: 'visitor-count:read', areaLabel: '人流統計' },
  { prefix: '/admin/daily', permission: 'daily:read', areaLabel: '每日作業' },
  { prefix: '/admin/accounts', permission: 'admin:read', areaLabel: '帳號管理' },
]

export default defineNuxtRouteMiddleware((to) => {
  const authStore = useAuthStore()

  if (authStore.activityClosed) return

  if (to.path === '/apply' || to.path.startsWith('/apply/')) {
    if (authStore.roles.some((role) => ['applicant', 'admin'].includes(role))) return

    throw createError({
      statusCode: 403,
      statusMessage: '您無權限進入此頁面',
      message: '目前帳號沒有「活動單位申請與查詢」的瀏覽權限。',
      fatal: true,
    })
  }

  if (!to.path.startsWith('/admin')) return

  const rule = protectedRoutes.find(({ prefix }) =>
    to.path === prefix || to.path.startsWith(`${prefix}/`),
  )

  const allowedRoles = rule
    ? PERMISSION_MAP[rule.permission]
    : Object.keys(PERMISSION_MAP)
        .filter((key) => key.endsWith(':read') && key !== 'applications:read')
        .flatMap((key) => PERMISSION_MAP[key as PermissionKey])

  if (authStore.roles.some((role) => allowedRoles.includes(role))) return

  throw createError({
    statusCode: 403,
    statusMessage: '您無權限進入此頁面',
    message: rule
      ? `目前帳號沒有「${rule.areaLabel}」的瀏覽權限。`
      : '目前帳號沒有後台管理權限。',
    fatal: true,
  })
})
