import { eq, sql } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { useRuntimeConfig } from '#imports'
import { ACCOUNT_MANAGEMENT_ROLES } from '#shared/constants/roles'
import { hashPassword } from '../utils/password'
import { roleList } from '../utils/authUser'
import type { User } from './applications'

/** Staff accounts. */

export const STAFF_ROLES: readonly string[] = ACCOUNT_MANAGEMENT_ROLES

export function hashNewPassword(plain: string): Promise<string> {
  return hashPassword(plain, Number(useRuntimeConfig().auth.bcryptRounds) || 12)
}

export function staffPayload(user: User) {
  return {
    id: String(user.id),
    name: user.name,
    account: user.account,
    email: user.email,
    role: user.role,
    roles: roleList(user.role, user.roles),
    isActive: user.isActive,
  }
}

/** The roles to store: admin implies every role, and a manager also has the staff role. */
export function normalizeRoles(roles: readonly string[]): { role: User['role']; roles: string[] } {
  const unique = [...new Set(roles)]
  if (unique.includes('admin')) return { role: 'admin', roles: [...STAFF_ROLES] }
  if (unique.includes('operations_manager') && !unique.includes('operations_staff')) unique.push('operations_staff')
  return { role: unique[0] as User['role'], roles: unique }
}

/** Condition: the user has the role, as primary or extra role. */
export function hasRoleSql(role: string) {
  return sql`(${schema.users.role} = ${role} OR JSON_CONTAINS(${schema.users.roles}, ${JSON.stringify(role)}))`
}

export async function findUser(id: number | null): Promise<User | null> {
  if (id === null) return null
  const [user] = await getDb().select().from(schema.users).where(eq(schema.users.id, id))
  return user ?? null
}
