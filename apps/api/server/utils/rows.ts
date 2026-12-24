import { getTableColumns } from 'drizzle-orm'
import type { MySqlTable } from 'drizzle-orm/mysql-core'
import { validationError, type ValidationErrors } from './errors'
import { dateIso, isoOrNull, parseTaipei, toDateOnly } from './taipeiTime'
import { isNumeric } from './validation'

/** Moving rows in and out of loosely typed JSON. */

const META_COLUMNS = new Set(['id', 'applicationId', 'createdAt', 'updatedAt'])

/**
 * A row as JSON the way the pages expect it: every time as ISO 8601 in Taipei
 * time, DATE columns included. `naming: 'snake'` uses the
 * column names instead of the property names.
 */
export function serializeRow(
  table: MySqlTable,
  row: Record<string, unknown>,
  { exclude = META_COLUMNS, naming = 'camel' }: { exclude?: ReadonlySet<string>; naming?: 'camel' | 'snake' } = {},
): Record<string, any> {
  const result: Record<string, any> = {}
  for (const [key, column] of Object.entries(getTableColumns(table))) {
    if (exclude.has(key)) continue
    const value = row[key]
    result[naming === 'snake' ? column.name : key] = value instanceof Date
      ? isoOrNull(value)
      : column.getSQLType() === 'date' ? dateIso(value as string | null) : value ?? null
  }
  return result
}

/** A stored record as JSON: its id as text, then its fields, without the case it belongs to or its timestamps. */
export function recordPayload(table: MySqlTable, row: Record<string, unknown>): Record<string, any> {
  return { id: String(row.id), ...serializeRow(table, row) }
}

/**
 * Converts input to what the table's columns hold. Keys that are not columns
 * are ignored, and so are the row's own id, owner and timestamps, which are
 * never the client's to set. A value that cannot be stored is a 422.
 */
export function toColumnValues(table: MySqlTable, input: Record<string, unknown>): Record<string, any> {
  const columns = getTableColumns(table)
  const values: Record<string, any> = {}
  const errors: ValidationErrors = {}

  for (const [key, value] of Object.entries(input)) {
    if (META_COLUMNS.has(key) || !Object.hasOwn(columns, key)) continue
    const column = columns[key]!
    const type = column.getSQLType()
    const converted = convert(type, value)
    const length = /^varchar\((\d+)\)$/.exec(type)?.[1]
    if (converted === undefined || (length && typeof converted === 'string' && [...converted].length > Number(length))) {
      errors[key] = ['資料格式不正確或內容過長']
    } else {
      values[key] = converted === null && column.notNull ? defaultFor(type) : converted
    }
  }
  if (Object.keys(errors).length > 0) throw validationError(errors)
  return values
}

/** The value for a column type; undefined when it does not fit. */
function convert(type: string, value: unknown): unknown {
  if (value === null || value === undefined) return null
  if (type === 'json') return value
  if (type === 'boolean') {
    if (typeof value === 'boolean') return value
    return value === 1 || value === '1' ? true : value === 0 || value === '0' ? false : undefined
  }
  if (type === 'date') return toDateOnly(value) ?? undefined
  if (type === 'timestamp' || type === 'datetime') return parseTaipei(value) ?? undefined
  if (/int/.test(type)) {
    if (!isNumeric(value)) return undefined
    const number = Math.round(Number(value))
    return number >= (type.includes('unsigned') ? 0 : -2147483648) && number <= 4294967295 ? number : undefined
  }
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (typeof value === 'boolean') return value ? '1' : '0'
  return undefined
}

function defaultFor(type: string): unknown {
  return type === 'boolean' ? false : /int/.test(type) ? 0 : ''
}
