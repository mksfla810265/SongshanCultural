/** Reading loosely typed input: form sections arrive as free-form JSON. */

/** Trimmed text of a scalar; '' for null, lists and objects. */
export function text(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  return typeof value === 'number' ? String(value) : ''
}

/** True for what counts as "not filled in": null, '', 0, '0', false, [] and {}. */
export function isUnset(value: unknown): boolean {
  if (!value || value === '0') return true
  return typeof value === 'object' && !(value instanceof Date) && Object.keys(value).length === 0
}

/** Null, blank text, or an empty list or object. Unlike isUnset, 0 and false are values. */
export function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true
  if (typeof value === 'string') return value.trim() === ''
  return typeof value === 'object' && !(value instanceof Date) && Object.keys(value).length === 0
}

/** The value when it is a list, else []. */
export function list<T = any>(value: unknown): T[] {
  return Array.isArray(value) ? value : []
}

/** Only the named keys that are present. */
export function pick(source: Record<string, any>, keys: readonly string[]): Record<string, any> {
  return Object.fromEntries(keys.filter((key) => Object.hasOwn(source, key)).map((key) => [key, source[key]]))
}

/** Groups rows by a key, keeping their order. */
export function groupBy<T, K>(rows: readonly T[], keyOf: (row: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const row of rows) {
    const key = keyOf(row)
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return groups
}
