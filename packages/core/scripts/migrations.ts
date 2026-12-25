/**
 * Lists the migrations in drizzle/ that the database does not have yet, and
 * with --apply runs them. For deploy.sh; in development use db:migrate.
 *
 *   npm run db:pending -w @vms/core [-- --apply] [--wait <seconds>]
 *
 * --apply uses the migrator `drizzle-kit migrate` is built on, because
 * drizzle-kit exits with 1 without saying what went wrong.
 * --wait keeps retrying a refused connection for that long: deploy.sh connects
 * through an ssh tunnel that may still be opening.
 *
 * Uses DB_* from packages/core/.env. Exits with 1 on any failure.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import type { RowDataPacket } from 'mysql2/promise'
import { closeDb, getDb, getPool } from '../src/db/client.ts'
import { databaseSettings } from '../src/env.ts'

// Must match drizzle-orm's migrator (drizzle-orm/mysql-core/dialect.js).
const MIGRATIONS_TABLE = '__drizzle_migrations'
const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url))

const { values } = parseArgs({
  options: { apply: { type: 'boolean', default: false }, wait: { type: 'string', default: '0' } },
})
const deadline = Date.now() + Number(values.wait) * 1000

const journal = JSON.parse(readFileSync(`${migrationsFolder}/meta/_journal.json`, 'utf8')) as {
  entries: { tag: string; when: number }[]
}
const { host, port, database } = databaseSettings()

async function connected(): Promise<void> {
  for (;;) {
    try {
      return void await getPool().query('SELECT 1')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ECONNREFUSED' || Date.now() >= deadline) throw error
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }
}

/** The migrator's own rule: everything newer than the last one applied. */
async function pendingMigrations(): Promise<string[]> {
  const [tables] = await getPool().query<RowDataPacket[]>(
    'SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?',
    [database, MIGRATIONS_TABLE],
  )
  let latest = 0
  if (tables.length > 0) {
    const [rows] = await getPool().query<RowDataPacket[]>(`SELECT MAX(created_at) AS latest FROM \`${MIGRATIONS_TABLE}\``)
    latest = Number(rows[0]?.latest ?? 0)
  }
  return journal.entries.filter((entry) => entry.when > latest).map((entry) => entry.tag)
}

try {
  await connected()
  const pending = await pendingMigrations()
  if (pending.length === 0) {
    console.log(`${database}: up to date`)
  } else {
    console.log(`${database}: ${pending.length} pending: ${pending.join(', ')}`)
    if (values.apply) {
      await migrate(getDb(), { migrationsFolder })
      console.log(`${database}: applied`)
    }
  }
} catch (error) {
  const { message, code, cause } = error as NodeJS.ErrnoException
  console.error(`${database} on ${host}:${port}: ${message || code}`)
  if (cause instanceof Error) console.error(cause.message)
  process.exitCode = 1
} finally {
  await closeDb()
}
