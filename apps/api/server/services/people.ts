import { roleList } from '../utils/authUser'
import type { User } from './applications'

/** People as shown next to what they did. */

export function personSummary(user: User) {
  return {
    id: String(user.id),
    name: user.name,
    account: user.account,
    email: user.email,
    role: user.role,
  }
}

export function personPayload(user: User | null | undefined) {
  return user ? { ...personSummary(user), roles: roleList(user.role, user.roles) } : null
}

/** Who wrote an entry; the entry stays when the account is deleted. */
export function authorPayload(user: User | null | undefined, deletedName: string) {
  return {
    id: user ? String(user.id) : null,
    name: user?.name ?? deletedName,
    roles: user ? roleList(user.role, user.roles) : [],
  }
}
