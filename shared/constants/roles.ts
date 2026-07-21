import type { Role } from '../types'

export type { Role } from '../types'

export const ROLE_LABELS: Record<Role, string> = {
  applicant: '活動單位',
  operations_manager: '維運管理人員',
  operations_staff: '維運人員',
  venue_ops: '場務人員',
  security: '保全人員',
  electrical: '機電人員',
  business_manager: '業務管理人員',
  business_staff: '業務人員',
  admin: '管理員',
}

export type DepartmentKey =
  | 'operations'
  | 'venue_ops'
  | 'security'
  | 'electrical'
  | 'business'

export const DEPARTMENT_LABELS: Record<DepartmentKey, string> = {
  operations: '維運',
  venue_ops: '場務',
  security: '保全',
  electrical: '機電',
  business: '業務',
}

export const DEPARTMENT_RESOURCES: Record<DepartmentKey, Resource> = {
  operations: 'operations',
  venue_ops: 'venue-ops',
  security: 'security',
  electrical: 'electrical',
  business: 'business',
}

export const DEPARTMENT_ROLES: Record<DepartmentKey, Role[]> = {
  operations: ['operations_manager', 'operations_staff'],
  venue_ops: ['venue_ops'],
  security: ['security'],
  electrical: ['electrical'],
  business: ['business_manager', 'business_staff'],
}

export const DEPARTMENT_MANAGERS: Record<DepartmentKey, Role> = {
  operations: 'operations_manager',
  venue_ops: 'venue_ops',
  security: 'security',
  electrical: 'electrical',
  business: 'business_manager',
}

export const ROLE_DEPARTMENTS = Object.fromEntries(
  Object.entries(DEPARTMENT_ROLES).flatMap(([department, roles]) =>
    roles.map((role) => [role, department]),
  ),
) as Partial<Record<Role, DepartmentKey>>

export const MANAGER_ROLES = Object.values(DEPARTMENT_MANAGERS)

export const ACCOUNT_MANAGEMENT_ROLES: Role[] = [
  'admin',
  'operations_manager',
  'operations_staff',
  'venue_ops',
  'security',
  'electrical',
  'business_staff',
]

export type PermissionAction = 'read' | 'write' | 'approve'

export type Resource =
  | 'applications'
  | 'operations'
  | 'venue-ops'
  | 'security'
  | 'electrical'
  | 'business'
  | 'anomaly'
  | 'search'
  | 'daily'
  | 'visitor-count'
  | 'admin'

export type PermissionKey = `${Resource}:${PermissionAction}`

const departmentRoleList = (department: DepartmentKey): Role[] => DEPARTMENT_ROLES[department]

export const PERMISSION_MAP: Record<PermissionKey, Role[]> = {
  'applications:read': ['applicant', 'admin'],
  'applications:write': ['applicant', 'admin'],
  'applications:approve': ['venue_ops', 'admin'],

  'operations:read': [...departmentRoleList('operations'), 'admin'],
  'operations:write': [...departmentRoleList('operations'), 'admin'],
  'operations:approve': ['operations_manager', 'admin'],

  'venue-ops:read': [...departmentRoleList('venue_ops'), 'admin'],
  'venue-ops:write': [...departmentRoleList('venue_ops'), 'admin'],
  'venue-ops:approve': ['venue_ops', 'admin'],

  'security:read': [...departmentRoleList('security'), 'admin'],
  'security:write': [...departmentRoleList('security'), 'admin'],
  'security:approve': ['security', 'admin'],

  'electrical:read': [...departmentRoleList('electrical'), 'admin'],
  'electrical:write': [...departmentRoleList('electrical'), 'admin'],
  'electrical:approve': ['electrical', 'admin'],

  'business:read': [...departmentRoleList('business'), 'admin'],
  'business:write': [...departmentRoleList('business'), 'admin'],
  'business:approve': ['business_manager', 'admin'],

  'anomaly:read': [
    ...departmentRoleList('operations'),
    ...departmentRoleList('venue_ops'),
    ...departmentRoleList('security'),
    ...departmentRoleList('electrical'),
    ...departmentRoleList('business'),
    'admin',
  ],
  'anomaly:write': [
    ...departmentRoleList('operations'),
    ...departmentRoleList('venue_ops'),
    ...departmentRoleList('security'),
    ...departmentRoleList('electrical'),
    ...departmentRoleList('business'),
    'admin',
  ],
  'anomaly:approve': ['operations_manager', 'venue_ops', 'admin'],

  'search:read': ['business_manager', 'business_staff', 'admin'],
  'search:write': ['admin'],
  'search:approve': ['admin'],

  'daily:read': [
    ...departmentRoleList('operations'),
    ...departmentRoleList('venue_ops'),
    ...departmentRoleList('security'),
    ...departmentRoleList('electrical'),
    ...departmentRoleList('business'),
    'admin',
  ],
  'daily:write': ['operations_manager', 'venue_ops', 'admin'],
  'daily:approve': ['operations_manager', 'venue_ops', 'admin'],

  'visitor-count:read': [
    ...departmentRoleList('operations'),
    ...departmentRoleList('venue_ops'),
    ...departmentRoleList('security'),
    ...departmentRoleList('electrical'),
    ...departmentRoleList('business'),
    'admin',
  ],
  'visitor-count:write': ['security', 'admin'],
  'visitor-count:approve': ['admin'],

  'admin:read': ['admin'],
  'admin:write': ['admin'],
  'admin:approve': ['admin'],
}

export function hasPermission(role: Role, permission: PermissionKey): boolean {
  const allowed = PERMISSION_MAP[permission]
  return allowed ? allowed.includes(role) : false
}

export function getPermissionsForRole(role: Role): PermissionKey[] {
  return (Object.entries(PERMISSION_MAP) as [PermissionKey, Role[]][])
    .filter(([, roles]) => roles.includes(role))
    .map(([key]) => key)
}

export function isManagerRole(role?: Role | null): boolean {
  return !!role && MANAGER_ROLES.includes(role)
}

export const ROLE_HOME_ROUTES: Record<Role, string> = {
  applicant: '/apply',
  operations_manager: '/admin/operations',
  operations_staff: '/admin/operations',
  venue_ops: '/admin/venue-ops',
  security: '/admin/security',
  electrical: '/admin/electrical',
  business_manager: '/admin/business',
  business_staff: '/admin/business',
  admin: '/admin',
}
