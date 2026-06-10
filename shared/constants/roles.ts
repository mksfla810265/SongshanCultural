import type { Role } from '../types'

export type { Role } from '../types'

export const ROLE_LABELS: Record<Role, string> = {
  applicant: '活動單位',
  operations_manager: '維運管理人員',
  operations_staff: '維運人員',
  venue_manager: '場務管理人員',
  venue_staff: '場務人員',
  security_manager: '保全管理人員',
  security_staff: '保全人員',
  electrical_manager: '機電管理人員',
  electrical_staff: '機電人員',
  business_manager: '業務管理人員',
  business_staff: '業務人員',
  case_closure_manager: '結案管理人員',
  case_closure_staff: '結案人員',
  admin: '管理員',
}

export type DepartmentKey =
  | 'operations'
  | 'venue_ops'
  | 'security'
  | 'electrical'
  | 'business'
  | 'case_closure'

export const DEPARTMENT_LABELS: Record<DepartmentKey, string> = {
  operations: '維運',
  venue_ops: '場務',
  security: '保全',
  electrical: '機電',
  business: '業務',
  case_closure: '結案',
}

export const DEPARTMENT_RESOURCES: Record<DepartmentKey, Resource> = {
  operations: 'operations',
  venue_ops: 'venue-ops',
  security: 'security',
  electrical: 'electrical',
  business: 'business',
  case_closure: 'case-closure',
}

export const DEPARTMENT_ROLES: Record<DepartmentKey, { manager: Role; staff: Role }> = {
  operations: { manager: 'operations_manager', staff: 'operations_staff' },
  venue_ops: { manager: 'venue_manager', staff: 'venue_staff' },
  security: { manager: 'security_manager', staff: 'security_staff' },
  electrical: { manager: 'electrical_manager', staff: 'electrical_staff' },
  business: { manager: 'business_manager', staff: 'business_staff' },
  case_closure: { manager: 'case_closure_manager', staff: 'case_closure_staff' },
}

export const ROLE_DEPARTMENTS = Object.fromEntries(
  Object.entries(DEPARTMENT_ROLES).flatMap(([department, roles]) => [
    [roles.manager, department],
    [roles.staff, department],
  ]),
) as Partial<Record<Role, DepartmentKey>>

export const MANAGER_ROLES = Object.values(DEPARTMENT_ROLES).map((roles) => roles.manager)

export const ACCOUNT_MANAGEMENT_ROLES: Role[] = [
  'admin',
  'operations_manager',
  'operations_staff',
  'venue_manager',
  'venue_staff',
  'security_manager',
  'security_staff',
  'electrical_manager',
  'electrical_staff',
  'business_manager',
  'business_staff',
  'case_closure_manager',
  'case_closure_staff',
]

export type PermissionAction = 'read' | 'write' | 'approve'

export type Resource =
  | 'applications'
  | 'operations'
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

export type PermissionKey = `${Resource}:${PermissionAction}`

const departmentRoleList = (department: DepartmentKey): Role[] => {
  const roles = DEPARTMENT_ROLES[department]
  return [roles.manager, roles.staff]
}

export const PERMISSION_MAP: Record<PermissionKey, Role[]> = {
  'applications:read': ['applicant', 'admin'],
  'applications:write': ['applicant', 'admin'],
  'applications:approve': ['venue_manager', 'admin'],

  'operations:read': [...departmentRoleList('operations'), 'admin'],
  'operations:write': [...departmentRoleList('operations'), 'admin'],
  'operations:approve': ['operations_manager', 'admin'],

  'venue-ops:read': [...departmentRoleList('venue_ops'), 'admin'],
  'venue-ops:write': [...departmentRoleList('venue_ops'), 'admin'],
  'venue-ops:approve': ['venue_manager', 'admin'],

  'security:read': [...departmentRoleList('security'), 'admin'],
  'security:write': [...departmentRoleList('security'), 'admin'],
  'security:approve': ['security_manager', 'admin'],

  'electrical:read': [...departmentRoleList('electrical'), 'admin'],
  'electrical:write': [...departmentRoleList('electrical'), 'admin'],
  'electrical:approve': ['electrical_manager', 'admin'],

  'business:read': [...departmentRoleList('business'), 'admin'],
  'business:write': [...departmentRoleList('business'), 'admin'],
  'business:approve': ['business_manager', 'admin'],

  'case-closure:read': [...departmentRoleList('case_closure'), 'admin'],
  'case-closure:write': [...departmentRoleList('case_closure'), 'admin'],
  'case-closure:approve': ['case_closure_manager', 'admin'],

  'anomaly:read': [
    ...departmentRoleList('operations'),
    ...departmentRoleList('venue_ops'),
    ...departmentRoleList('security'),
    ...departmentRoleList('electrical'),
    ...departmentRoleList('business'),
    ...departmentRoleList('case_closure'),
    'admin',
  ],
  'anomaly:write': [
    ...departmentRoleList('operations'),
    ...departmentRoleList('venue_ops'),
    ...departmentRoleList('security'),
    ...departmentRoleList('electrical'),
    ...departmentRoleList('business'),
    ...departmentRoleList('case_closure'),
    'admin',
  ],
  'anomaly:approve': ['operations_manager', 'venue_manager', 'admin'],

  'search:read': ['business_manager', 'business_staff', 'admin'],
  'search:write': ['admin'],
  'search:approve': ['admin'],

  'daily:read': [
    ...departmentRoleList('operations'),
    ...departmentRoleList('venue_ops'),
    ...departmentRoleList('security'),
    ...departmentRoleList('electrical'),
    ...departmentRoleList('business'),
    ...departmentRoleList('case_closure'),
    'admin',
  ],
  'daily:write': ['operations_manager', 'venue_manager', 'admin'],
  'daily:approve': ['operations_manager', 'venue_manager', 'admin'],

  'visitor-count:read': [...departmentRoleList('venue_ops'), ...departmentRoleList('security'), ...departmentRoleList('business'), 'admin'],
  'visitor-count:write': ['venue_manager', 'security_manager', 'admin'],
  'visitor-count:approve': ['venue_manager', 'admin'],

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
  venue_manager: '/admin/venue-ops',
  venue_staff: '/admin/venue-ops',
  security_manager: '/admin/security',
  security_staff: '/admin/security',
  electrical_manager: '/admin/electrical',
  electrical_staff: '/admin/electrical',
  business_manager: '/admin/business',
  business_staff: '/admin/business',
  case_closure_manager: '/admin/case-closure',
  case_closure_staff: '/admin/case-closure',
  admin: '/admin',
}
