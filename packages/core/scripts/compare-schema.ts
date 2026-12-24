/**
 * Compares the structure of two databases on the same MariaDB server and
 * prints every difference: tables, columns, indexes, foreign keys and CHECK
 * constraints. Exits 1 when they differ.
 *
 *   npm run db:compare -w @vms/core -- <expected> <actual>
 *
 * Used to prove src/db/schema.ts matches a database built by the Laravel
 * migrations: apply the Drizzle migrations to an empty database, then compare
 * it with the Laravel one. Connection settings come from DB_HOST, DB_PORT,
 * DB_USERNAME and DB_PASSWORD; DB_DATABASE is not used.
 *
 * MariaDB only: CHECK_CONSTRAINTS.TABLE_NAME does not exist in MySQL.
 */
import mysql from 'mysql2/promise'
import type { RowDataPacket } from 'mysql2/promise'

// Laravel's and Drizzle's bookkeeping tables.
const IGNORED_TABLES = new Set([
  'migrations',
  'cache',
  'cache_locks',
  'jobs',
  'job_batches',
  'failed_jobs',
  'sessions',
  'password_reset_tokens',
  '__drizzle_migrations',
])

type Structure = Map<string, Record<string, unknown>>

async function readStructure(connection: mysql.Connection, schema: string): Promise<Structure> {
  const structure: Structure = new Map()
  const keep = (table: string) => !IGNORED_TABLES.has(table)
  const query = async (sql: string) => {
    const [rows] = await connection.query<RowDataPacket[]>(sql, [schema])
    return rows.filter((row) => keep(String(row.table_name)))
  }

  for (const row of await query(`
    SELECT TABLE_NAME AS table_name, ENGINE AS engine, TABLE_COLLATION AS collation,
           ROW_FORMAT AS row_format, TABLE_COMMENT AS comment
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'`)) {
    const { table_name, ...rest } = row
    structure.set(`${table_name}`, rest)
  }

  for (const row of await query(`
    SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name, ORDINAL_POSITION AS position,
           COLUMN_TYPE AS type, IS_NULLABLE AS nullable, COLUMN_DEFAULT AS \`default\`,
           EXTRA AS extra, CHARACTER_SET_NAME AS charset, COLLATION_NAME AS collation,
           COLUMN_COMMENT AS comment
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = ?`)) {
    const { table_name, column_name, ...rest } = row
    structure.set(`${table_name}.${column_name}`, rest)
  }

  const indexes = new Map<string, { unique: boolean; type: string; columns: string[] }>()
  for (const row of await query(`
    SELECT TABLE_NAME AS table_name, INDEX_NAME AS index_name, NON_UNIQUE AS non_unique,
           COLUMN_NAME AS column_name, SUB_PART AS sub_part, INDEX_TYPE AS index_type
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = ?
    ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`)) {
    const key = `${row.table_name} index ${row.index_name}`
    const index = indexes.get(key) ?? { unique: Number(row.non_unique) === 0, type: String(row.index_type), columns: [] }
    index.columns.push(row.sub_part == null ? String(row.column_name) : `${row.column_name}(${row.sub_part})`)
    indexes.set(key, index)
  }
  for (const [key, index] of indexes) structure.set(key, index)

  const foreignKeys = new Map<string, { columns: string[]; references: string; referencedColumns: string[]; onUpdate: string; onDelete: string }>()
  for (const row of await query(`
    SELECT k.TABLE_NAME AS table_name, k.CONSTRAINT_NAME AS constraint_name, k.COLUMN_NAME AS column_name,
           k.REFERENCED_TABLE_NAME AS referenced_table, k.REFERENCED_COLUMN_NAME AS referenced_column,
           r.UPDATE_RULE AS on_update, r.DELETE_RULE AS on_delete
    FROM information_schema.KEY_COLUMN_USAGE k
    JOIN information_schema.REFERENTIAL_CONSTRAINTS r
      ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA
     AND r.TABLE_NAME = k.TABLE_NAME
     AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
    WHERE k.TABLE_SCHEMA = ? AND k.REFERENCED_TABLE_NAME IS NOT NULL
    ORDER BY k.TABLE_NAME, k.CONSTRAINT_NAME, k.ORDINAL_POSITION`)) {
    const key = `${row.table_name} foreign ${row.constraint_name}`
    const foreignKey = foreignKeys.get(key) ?? {
      columns: [],
      // The referenced schema differs between the two databases by design.
      references: String(row.referenced_table),
      referencedColumns: [],
      onUpdate: String(row.on_update),
      onDelete: String(row.on_delete),
    }
    foreignKey.columns.push(String(row.column_name))
    foreignKey.referencedColumns.push(String(row.referenced_column))
    foreignKeys.set(key, foreignKey)
  }
  for (const [key, foreignKey] of foreignKeys) structure.set(key, foreignKey)

  for (const row of await query(`
    SELECT TABLE_NAME AS table_name, CONSTRAINT_NAME AS constraint_name, CHECK_CLAUSE AS clause
    FROM information_schema.CHECK_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = ?`)) {
    structure.set(`${row.table_name} check ${row.constraint_name}`, { clause: row.clause })
  }

  return structure
}

function describe(value: Record<string, unknown>): string {
  return Object.entries(value)
    .map(([key, item]) => `${key}=${JSON.stringify(item)}`)
    .join(' ')
}

export function diffStructures(expected: Structure, actual: Structure): string[] {
  const differences: string[] = []
  const keys = [...new Set([...expected.keys(), ...actual.keys()])].sort()

  for (const key of keys) {
    const want = expected.get(key)
    const have = actual.get(key)
    if (!have) {
      differences.push(`- missing  ${key}  (${describe(want!)})`)
    } else if (!want) {
      differences.push(`+ extra    ${key}  (${describe(have)})`)
    } else {
      const changed = Object.keys({ ...want, ...have }).filter(
        (field) => JSON.stringify(want[field]) !== JSON.stringify(have[field]),
      )
      for (const field of changed) {
        differences.push(`~ changed  ${key}  ${field}: ${JSON.stringify(want[field])} -> ${JSON.stringify(have[field])}`)
      }
    }
  }
  return differences
}

async function main() {
  const [expectedSchema, actualSchema] = process.argv.slice(2)
  if (!expectedSchema || !actualSchema) {
    console.error('Usage: npm run db:compare -w @vms/core -- <expected database> <actual database>')
    process.exit(2)
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME || 'root',
    password: process.env.DB_PASSWORD ?? '',
  })
  try {
    const expected = await readStructure(connection, expectedSchema)
    const actual = await readStructure(connection, actualSchema)
    if (expected.size === 0) throw new Error(`Database ${expectedSchema} has no tables (or does not exist).`)
    if (actual.size === 0) throw new Error(`Database ${actualSchema} has no tables (or does not exist).`)

    const differences = diffStructures(expected, actual)
    const tables = [...expected.keys()].filter((key) => !/[ .]/.test(key)).length
    if (differences.length === 0) {
      console.log(`${expectedSchema} and ${actualSchema} match: ${tables} tables, ${expected.size} objects compared.`)
      return
    }
    console.log(`${differences.length} difference(s), ${expectedSchema} (expected) vs ${actualSchema} (actual):`)
    for (const line of differences) console.log(line)
    process.exitCode = 1
  } finally {
    await connection.end()
  }
}

if (import.meta.main) await main()
