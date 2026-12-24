import { defineEventHandler, setResponseStatus } from 'h3'
import { eq } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { bodyInput } from '../../../utils/input'
import { unique, validate } from '../../../utils/validation'
import { findUser, hashNewPassword, normalizeRoles, staffPayload, STAFF_ROLES } from '../../../services/accounts'

const isTaken = (column: typeof schema.users.account | typeof schema.users.email) => unique(async (value) =>
  (await getDb().select({ id: schema.users.id }).from(schema.users).where(eq(column, value)).limit(1)).length > 0)

/** POST /api/admin/staff: a new staff account, which must change its password at first sign-in. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['admin'])
  const input = await validate(await bodyInput(event), {
    name: 'required|string|max:255',
    account: ['required', 'alpha_num', 'max:255', isTaken(schema.users.account)],
    email: ['nullable', 'email', 'max:255', isTaken(schema.users.email)],
    password: 'required|string|min:1|max:128',
    roles: 'required|array|min:1',
    'roles.*': `required|in:${STAFF_ROLES.join(',')}`,
  }, {
    'account.unique': '帳號已有人使用',
    'account.alpha_num': '帳號只能使用英文字母與數字',
    'email.unique': 'email 已有人使用',
  })

  const now = new Date()
  const [result] = await getDb().insert(schema.users).values({
    name: input.name,
    account: String(input.account),
    email: input.email ?? null,
    password: await hashNewPassword(input.password),
    ...normalizeRoles(input.roles),
    isActive: true,
    mustChangePassword: true,
    createdAt: now,
    updatedAt: now,
  })
  setResponseStatus(event, 201)
  return staffPayload((await findUser(result.insertId))!)
})
