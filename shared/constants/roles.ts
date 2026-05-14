import type { Role } from '../types'

/** Chinese labels for each role */
export const ROLE_LABELS: Record<Role, string> = {
  applicant: '申請者',
  venue_ops: '場地管理組',
  security: '安全管理組',
  electrical: '水電管理組',
  business: '營運企劃組',
  case_closure: '結案管理組',
  admin: '系統管理員',
}

/** Permission action types */
export type PermissionAction = 'read' | 'write' | 'approve'

/** Resources in the system */
export type Resource =
  | 'applications'
  | 'venue-ops'
  | 'security'
  | 'electrical'
  | 'business'
  | 'case-closure'
  | 'anomaly'
  | 'search'
  | 'daily'
  | 'visitor-count'
  | 'admin'

/** Permission key format: resource:action */
export type PermissionKey = `${Resource}:${PermissionAction}`

/**
 * Permission map: each permission key maps to the roles that are allowed.
 * `admin` has access to everything and is included in all entries.
 */
export const PERMISSION_MAP: Record<PermissionKey, Role[]> = {
  // Applications
  'applications:read': ['applicant', 'venue_ops', 'security', 'electrical', 'business', 'case_closure', 'admin'],
  'applications:write': ['applicant', 'admin'],
  'applications:approve': ['venue_ops', 'admin'],

  // Venue Operations
  'venue-ops:read': ['venue_ops', 'admin'],
  'venue-ops:write': ['venue_ops', 'admin'],
  'venue-ops:approve': ['venue_ops', 'admin'],

  // Security
  'security:read': ['security', 'venue_ops', 'admin'],
  'security:write': ['security', 'admin'],
  'security:approve': ['security', 'admin'],

  // Electrical
  'electrical:read': ['electrical', 'venue_ops', 'admin'],
  'electrical:write': ['electrical', 'admin'],
  'electrical:approve': ['electrical', 'admin'],

  // Business
  'business:read': ['business', 'venue_ops', 'admin'],
  'business:write': ['business', 'admin'],
  'business:approve': ['business', 'admin'],

  // Case Closure
  'case-closure:read': ['case_closure', 'venue_ops', 'admin'],
  'case-closure:write': ['case_closure', 'admin'],
  'case-closure:approve': ['case_closure', 'admin'],

  // Anomaly Reports
  'anomaly:read': ['venue_ops', 'security', 'electrical', 'business', 'case_closure', 'admin'],
  'anomaly:write': ['venue_ops', 'security', 'electrical', 'business', 'case_closure', 'admin'],
  'anomaly:approve': ['venue_ops', 'admin'],

  // Search
  'search:read': ['venue_ops', 'security', 'electrical', 'business', 'case_closure', 'admin'],
  'search:write': ['admin'],
  'search:approve': ['admin'],

  // Daily Schedule
  'daily:read': ['venue_ops', 'security', 'electrical', 'business', 'case_closure', 'admin'],
  'daily:write': ['venue_ops', 'admin'],
  'daily:approve': ['venue_ops', 'admin'],

  // Visitor Count
  'visitor-count:read': ['venue_ops', 'security', 'business', 'admin'],
  'visitor-count:write': ['venue_ops', 'security', 'admin'],
  'visitor-count:approve': ['venue_ops', 'admin'],

  // Admin
  'admin:read': ['admin'],
  'admin:write': ['admin'],
  'admin:approve': ['admin'],
}

/**
 * Check whether a given role has a specific permission.
 */
export function hasPermission(role: Role, permission: PermissionKey): boolean {
  const allowed = PERMISSION_MAP[permission]
  return allowed ? allowed.includes(role) : false
}

/**
 * Get all permissions for a given role.
 */
export function getPermissionsForRole(role: Role): PermissionKey[] {
  return (Object.entries(PERMISSION_MAP) as [PermissionKey, Role[]][])
    .filter(([, roles]) => roles.includes(role))
    .map(([key]) => key)
}

/** Role-based home routes for post-login navigation */
export const ROLE_HOME_ROUTES: Record<Role, string> = {
  applicant: '/apply',
  venue_ops: '/admin/venue-ops',
  security: '/admin/security',
  electrical: '/admin/electrical',
  business: '/admin/business',
  case_closure: '/admin/case-closure',
  admin: '/admin',
}
