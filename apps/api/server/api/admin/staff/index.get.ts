import { defineEventHandler } from 'h3'
import { asc, or } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { DEPARTMENT_MANAGERS, DEPARTMENT_ROLES, type DepartmentKey } from '#shared/constants/roles'
import { requireEventRoles } from '../../../utils/authorization'
import { forbidden } from '../../../utils/errors'
import { queryInput } from '../../../utils/input'
import { requireSessionUser } from '../../../utils/session'
import { hasRoleSql, staffPayload, STAFF_ROLES } from '../../../services/accounts'

/** GET /api/admin/staff?department=&includeAdmins=: admin sees everyone, a manager their own department. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['operations_manager'])
  const user = requireSessionUser(event)
  const query = queryInput(event)
  const department = Object.hasOwn(DEPARTMENT_ROLES, String(query.department)) ? query.department as DepartmentKey : null

  if (!user.roles.includes('admin')) {
    const manager = department && DEPARTMENT_MANAGERS[department]
    if (!manager || !user.roles.includes(manager)) {
      throw forbidden('Only administrators or department managers can view users.')
    }
  }

  const roles = new Set<string>(department ? DEPARTMENT_ROLES[department] : STAFF_ROLES)
  if (['1', 'true', 'on', 'yes'].includes(String(query.includeAdmins))) roles.add('admin')
  const users = await getDb().select().from(schema.users)
    .where(or(...[...roles].map(hasRoleSql)))
    .orderBy(asc(schema.users.role), asc(schema.users.name))
  return users.map(staffPayload)
})
