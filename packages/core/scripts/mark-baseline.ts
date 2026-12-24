/**
 * Marks drizzle/0000_baseline.sql as applied on a database the Laravel
 * migrations already built, so `npm run db:migrate` starts from the next
 * migration instead of failing on CREATE TABLE.
 *
 *   npm run db:baseline -w @vms/core
 *
 * Uses DB_* from packages/core/.env. Run it once per such database. A database
 * created empty does not need it: db:migrate applies the baseline itself.
 *
 * It only checks that every table of the baseline exists. To prove the
 * columns, indexes and keys match too, apply the migrations to an empty
 * database and run db:compare against this one first.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import mysql from 'mysql2/promise'
import type { RowDataPacket } from 'mysql2/promise'
import { databaseSettings } from '../src/env.ts'

// Must match drizzle-orm's migrator (drizzle-orm/mysql-core/dialect.js).
const MIGRATIONS_TABLE = '__drizzle_migrations'

const journal = JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json', import.meta.url), 'utf8')) as {
  entries: { tag: string; when: number }[]
}
const baseline = journal.entries[0]
if (baseline?.tag !== '0000_baseline') throw new Error('drizzle/meta/_journal.json does not start with 0000_baseline.')
// drizzle-orm hashes the whole file as read.
const hash = createHash('sha256')
  .update(readFileSync(new URL(`../drizzle/${baseline.tag}.sql`, import.meta.url)).toString())
  .digest('hex')

// The baseline's own tables: later migrations add and drop some.
const snapshot = JSON.parse(readFileSync(new URL('../drizzle/meta/0000_snapshot.json', import.meta.url), 'utf8')) as {
  tables: Record<string, { name: string }>
}
const expectedTables = Object.values(snapshot.tables).map((table) => table.name)

const settings = databaseSettings()
const connection = await mysql.createConnection(settings)
try {
  const [rows] = await connection.query<RowDataPacket[]>(
    'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
    [settings.database],
  )
  const present = new Set(rows.map((row) => String(row.name)))
  const missing = expectedTables.filter((name) => !present.has(name))
  if (missing.length === expectedTables.length) {
    console.error(`${settings.database} has none of the schema's tables: run db:migrate instead.`)
    process.exit(1)
  }
  if (missing.length > 0) {
    console.error(`${settings.database} is missing ${missing.length} table(s): ${missing.join(', ')}`)
    console.error('Run the remaining Laravel migrations first; nothing was marked.')
    process.exit(1)
  }

  await connection.query(
    `CREATE TABLE IF NOT EXISTS \`${MIGRATIONS_TABLE}\` (id serial primary key, hash text not null, created_at bigint)`,
  )
  const [applied] = await connection.query<RowDataPacket[]>(`SELECT hash, created_at FROM \`${MIGRATIONS_TABLE}\``)
  if (applied.length > 0) {
    console.log(`${settings.database} already records ${applied.length} Drizzle migration(s); nothing to do.`)
  } else {
    await connection.query(`INSERT INTO \`${MIGRATIONS_TABLE}\` (hash, created_at) VALUES (?, ?)`, [hash, baseline.when])
    console.log(`${settings.database}: ${baseline.tag} marked as applied (${expectedTables.length} tables found).`)
  }
} finally {
  await connection.end()
}
