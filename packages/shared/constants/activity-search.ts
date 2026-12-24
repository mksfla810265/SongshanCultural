import type { Role } from '../types'

export const ACTIVITY_SEARCH_PATHS = {
  venueOps: '/admin/venue-ops/activity',
  operations: '/admin/operations/activity',
  business: '/admin/business/activity',
  admin: '/admin/activity',
} as const

export type ActivitySearchPath = (typeof ACTIVITY_SEARCH_PATHS)[keyof typeof ACTIVITY_SEARCH_PATHS]

export const OPERATIONS_ACTIVITY_SEARCH_API = '/api/admin/operations/activity-search'

export const ACTIVITY_SEARCH_ROLES: readonly Role[] = [
  'venue_ops',
  'operations_staff',
  'operations_manager',
  'business_staff',
  'admin',
]

export function getActivitySearchBasePath(path: string): ActivitySearchPath | undefined {
  return Object.values(ACTIVITY_SEARCH_PATHS).find(basePath =>
    path === basePath || path.startsWith(`${basePath}/`),
  )
}
