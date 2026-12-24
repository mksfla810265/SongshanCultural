import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2'
import mysql, { type Pool } from 'mysql2/promise'
import { databaseSettings } from '../env.ts'
import * as schema from './schema.ts'

/**
 * Session settings applied to every connection: Taipei time and strict mode. The
 * time zone matters for TIMESTAMP columns, which MySQL converts using the
 * session time zone: without it a server running in UTC would shift them.
 */
const SESSION_SQL = [
  "SET time_zone = '+08:00'",
  "SET SESSION sql_mode = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'",
]

export type Database = MySql2Database<typeof schema>

/** A transaction, as passed to the callback of `getDb().transaction()`. */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

/** What a query runs on: the pool, or the transaction the caller is in. */
export type Db = Database | Tx

let pool: Pool | undefined
let db: Database | undefined

export function getPool(): Pool {
  if (!pool) {
    const settings = databaseSettings()
    pool = mysql.createPool({
      ...settings,
      charset: 'UTF8MB4_UNICODE_CI',
      // DATETIME values carry no zone; they are Taipei time (see SESSION_SQL).
      timezone: '+08:00',
      // Return JSON columns as text; the schema's json() type parses them.
      // Without this mysql2 parses MariaDB JSON itself, and a column holding a
      // JSON string ("abc") would reach json() already unwrapped.
      jsonStrings: true,
      connectionLimit: 10,
      supportBigNumbers: true,
    })
    // Queued on the new connection ahead of any query a caller sends on it.
    // Listened for on the underlying callback pool: the promise pool forwards
    // the same callback-style connection but is typed as a promise one.
    pool.pool.on('connection', (connection) => {
      for (const sql of SESSION_SQL) {
        connection.query(sql, (error) => {
          if (error) console.error('[db] session setup failed:', sql, error)
        })
      }
    })
  }
  return pool
}

export function getDb(): Database {
  db ??= drizzle({ client: getPool(), schema, mode: 'default' })
  return db
}

/** Closes the pool; call on shutdown so the process can exit. */
export async function closeDb(): Promise<void> {
  const current = pool
  pool = undefined
  db = undefined
  await current?.end()
}
