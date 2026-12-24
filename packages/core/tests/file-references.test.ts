import assert from 'node:assert/strict'
import { test } from 'node:test'
import { is } from 'drizzle-orm'
import { getTableConfig, MySqlTable } from 'drizzle-orm/mysql-core'
import * as schema from '../src/db/schema.ts'
import { FILE_TABLES, fileColumns } from '../src/fileReferences.ts'

// The nightly cleanup deletes files no record refers to, so a file column that
// is not read there would lose its files.
test('every table with file columns is checked for references', () => {
  const name = (table: MySqlTable) => getTableConfig(table).name
  const withFiles = (Object.values(schema) as unknown[])
    .filter((value): value is MySqlTable => is(value, MySqlTable))
    .filter((table) => Object.keys(fileColumns(table)).length > 0)
  assert.deepEqual(withFiles.map(name).sort(), FILE_TABLES.map(name).sort())
})
