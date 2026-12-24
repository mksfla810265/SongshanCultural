import { eq } from 'drizzle-orm'
import type { Database } from '../src/db/client.ts'
import { users } from '../src/db/schema.ts'
import { hashPassword } from '../src/password.ts'
import { BCRYPT_ROUNDS, type Seeder } from './seeder.ts'

/** Accounts every installation starts with. Ported from the Laravel UserSeeder. */
const USERS = [
  { name: '系統管理員', account: 'admin', password: '31841680', role: 'admin', phone: '0900000000' },
] as const

/**
 * Creates the accounts that do not exist yet. An existing account is left as
 * it is, so running again never resets a password that has been changed.
 */
export const usersSeeder: Seeder = {
  name: 'users',
  description: '預設帳號（系統管理員）',
  async run(db: Database) {
    const created: string[] = []
    const existing: string[] = []

    for (const user of USERS) {
      const [found] = await db.select({ id: users.id }).from(users).where(eq(users.account, user.account))
      if (found) {
        existing.push(user.account)
        continue
      }
      const now = new Date()
      await db.insert(users).values({
        name: user.name,
        account: user.account,
        email: null,
        password: await hashPassword(user.password, BCRYPT_ROUNDS),
        role: user.role,
        phone: user.phone,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      created.push(user.account)
    }

    return [
      created.length ? `建立 ${created.join(', ')}` : '',
      existing.length ? `已存在、未更動 ${existing.join(', ')}` : '',
    ].filter(Boolean).join('；')
  },
}
