import { validationError, type ValidationErrors } from './errors'
import { parseTaipei } from './taipeiTime'

/**
 * Validates request input against rule lists written as in Laravel, with the
 * same meaning, error keys ("items.0.name") and default messages: the pages
 * rely on them.
 *
 *   const data = await validate(input, {
 *     name: 'required|string|max:255',
 *     'items.*.id': ['required', exists(fileExists)],
 *   }, { 'name.required': '請填寫名稱' })
 *
 * Returns only the fields that have rules. Where a field has rules of its own
 * *and* rules for its keys, only the keys that have rules are returned.
 */

type Data = Record<string, any>
type Fail = (message: string) => void
/** A check of its own; like the built-in rules it is skipped for missing or empty values. */
export interface CustomRule {
  (value: any, fail: Fail, attribute: string, data: Data): void | Promise<void>
  /** Name used to look up a message; database checks also run only when the value is otherwise valid. */
  database?: 'exists' | 'unique'
}
export type RuleList = string | readonly (string | CustomRule | false | null | undefined)[]
export type RuleSet = Record<string, RuleList>

interface Rule {
  name: string
  args: string[]
  check?: CustomRule
}

const MISSING = Symbol('missing')

/** Rules that also run when the value is missing or empty. */
const IMPLICIT = new Set(['required', 'required_with', 'required_without', 'required_if', 'prohibited_unless'])
const NUMERIC = new Set(['numeric', 'integer', 'decimal'])

function parseRules(list: RuleList): Rule[] {
  const items = typeof list === 'string' ? list.split('|') : list
  return items.flatMap((item): Rule[] => {
    if (!item) return []
    if (typeof item === 'function') return [{ name: 'custom', args: [], check: item }]
    const at = item.indexOf(':')
    if (at < 0) return [{ name: item, args: [] }]
    const name = item.slice(0, at)
    const value = item.slice(at + 1)
    return [{ name, args: ['regex', 'date_format'].includes(name) ? [value] : value.split(',') }]
  })
}

/** Value at a dotted path, or MISSING. */
function valueAt(data: unknown, path: string): unknown {
  let current: any = data
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object' || !Object.hasOwn(current, key)) return MISSING
    current = current[key]
  }
  return current
}

function setAt(target: Data, path: string, value: unknown, source: Data) {
  const keys = path.split('.')
  let current: any = target
  let origin: any = source
  keys.forEach((key, index) => {
    if (index === keys.length - 1) {
      current[key] = value
      return
    }
    origin = origin?.[key]
    // Own keys only: a key named "constructor" must not reach Object itself.
    if (!Object.hasOwn(current, key)) current[key] = Array.isArray(origin) ? [] : {}
    current = current[key]
  })
}

/** Turns "items.*.id" into "items.0.id", "items.1.id", ... for the items present. */
function expand(data: Data, pattern: string): string[] {
  const keys = pattern.split('.')
  let paths: { path: string[]; value: any }[] = [{ path: [], value: data }]
  for (const [index, key] of keys.entries()) {
    paths = paths.flatMap(({ path, value }) => {
      if (key === '*') {
        if (value === null || typeof value !== 'object') return []
        return Object.keys(value).map((item) => ({ path: [...path, item], value: value[item] }))
      }
      const next = value !== null && typeof value === 'object' && Object.hasOwn(value, key) ? value[key] : undefined
      // Below a wildcard the item exists, so a rule on its missing key still applies.
      if (next === undefined && keys.slice(index + 1).includes('*')) return []
      return [{ path: [...path, key], value: next }]
    })
  }
  return paths.map(({ path }) => path.join('.'))
}

function isEmpty(value: unknown): boolean {
  if (value === MISSING || value === null || value === undefined) return true
  if (typeof value === 'string') return value.trim() === ''
  return typeof value === 'object' && Object.keys(value).length === 0
}

export function isNumeric(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value)
  return typeof value === 'string' && /^\s*[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?\s*$/i.test(value)
}

function isInteger(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isSafeInteger(value)
  return typeof value === 'string' && /^\s*[+-]?(0|[1-9]\d*)\s*$/.test(value) && Number.isSafeInteger(Number(value))
}

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+$/

/** What min / max / between / size measure, and which wording the message uses. */
function measure(value: unknown, numeric: boolean): { kind: 'numeric' | 'array' | 'string'; size: number } {
  if (numeric && isNumeric(value)) return { kind: 'numeric', size: Number(value) }
  if (value !== null && typeof value === 'object') return { kind: 'array', size: Object.keys(value).length }
  return { kind: numeric ? 'numeric' : 'string', size: [...String(value ?? '')].length }
}

/** "signatures.venueOps" -> "signatures.venue ops", as fields are named in the messages. */
function displayName(attribute: string, pattern: string): string {
  if (pattern.includes('*')) return attribute
  return attribute.replace(/(.)(?=[A-Z])/g, '$1_').toLowerCase().replaceAll('_', ' ')
}

const SIZE_MESSAGES = {
  max: {
    array: (name: string, [max]: string[]) => `The ${name} field must not have more than ${max} items.`,
    numeric: (name: string, [max]: string[]) => `The ${name} field must not be greater than ${max}.`,
    string: (name: string, [max]: string[]) => `The ${name} field must not be greater than ${max} characters.`,
  },
  min: {
    array: (name: string, [min]: string[]) => `The ${name} field must have at least ${min} items.`,
    numeric: (name: string, [min]: string[]) => `The ${name} field must be at least ${min}.`,
    string: (name: string, [min]: string[]) => `The ${name} field must be at least ${min} characters.`,
  },
  size: {
    array: (name: string, [size]: string[]) => `The ${name} field must contain ${size} items.`,
    numeric: (name: string, [size]: string[]) => `The ${name} field must be ${size}.`,
    string: (name: string, [size]: string[]) => `The ${name} field must be ${size} characters.`,
  },
  between: {
    array: (name: string, [min, max]: string[]) => `The ${name} field must have between ${min} and ${max} items.`,
    numeric: (name: string, [min, max]: string[]) => `The ${name} field must be between ${min} and ${max}.`,
    string: (name: string, [min, max]: string[]) => `The ${name} field must be between ${min} and ${max} characters.`,
  },
} as const

const MESSAGES: Record<string, (name: string, args: string[], data: Data) => string> = {
  required: (name) => `The ${name} field is required.`,
  required_with: (name, args) => `The ${name} field is required when ${args.map((other) => displayName(other, '')).join(' / ')} is present.`,
  required_without: (name, args) => `The ${name} field is required when ${args.map((other) => displayName(other, '')).join(' / ')} is not present.`,
  required_if: (name, [other, value]) => `The ${name} field is required when ${displayName(other!, '')} is ${value}.`,
  prohibited_unless: (name, [other, ...values]) => `The ${name} field is prohibited unless ${displayName(other!, '')} is in ${values.join(', ')}.`,
  string: (name) => `The ${name} field must be a string.`,
  array: (name) => `The ${name} field must be an array.`,
  integer: (name) => `The ${name} field must be an integer.`,
  numeric: (name) => `The ${name} field must be a number.`,
  boolean: (name) => `The ${name} field must be true or false.`,
  date: (name) => `The ${name} field must be a valid date.`,
  date_format: (name, [format]) => `The ${name} field must match the format ${format}.`,
  after_or_equal: (name, [date], data) => `The ${name} field must be a date after or equal to ${dateArgument(date!, data).label}.`,
  before_or_equal: (name, [date], data) => `The ${name} field must be a date before or equal to ${dateArgument(date!, data).label}.`,
  in: (name) => `The selected ${name} is invalid.`,
  regex: (name) => `The ${name} field format is invalid.`,
  email: (name) => `The ${name} field must be a valid email address.`,
  distinct: (name) => `The ${name} field has a duplicate value.`,
  alpha_num: (name) => `The ${name} field must only contain letters and numbers.`,
  decimal: (name, args) => `The ${name} field must have ${args.join('-')} decimal places.`,
  starts_with: (name, args) => `The ${name} field must start with one of the following: ${args.join(', ')}.`,
}

/** A date rule compares with another field when one has that name, else with a literal date. */
function dateArgument(arg: string, data: Data): { value: unknown; label: string } {
  const other = valueAt(data, arg)
  if (other !== MISSING) return { value: other, label: displayName(arg, '') }
  return /^\d/.test(arg) ? { value: arg, label: arg } : { value: null, label: displayName(arg, '') }
}

function passes(rule: Rule, attribute: string, pattern: string, value: unknown, numeric: boolean, data: Data): boolean {
  const { name, args } = rule
  switch (name) {
    case 'required': return !isEmpty(value)
    case 'required_with': return args.every((other) => isEmpty(valueAt(data, other))) || !isEmpty(value)
    case 'required_without': return args.every((other) => !isEmpty(valueAt(data, other))) || !isEmpty(value)
    case 'required_if': return !args.slice(1).includes(String(valueAt(data, args[0]!))) || !isEmpty(value)
    case 'prohibited_unless': return args.slice(1).includes(String(valueAt(data, args[0]!))) || isEmpty(value)
    case 'string': return typeof value === 'string'
    case 'array':
      return value !== null && typeof value === 'object'
        && (args.length === 0 || Object.keys(value).every((key) => args.includes(key)))
    case 'integer': return isInteger(value)
    case 'numeric': return isNumeric(value)
    case 'boolean': return [true, false, 0, 1, '0', '1'].includes(value as any)
    case 'date': return parseTaipei(value) !== null
    case 'date_format': {
      const shape = args[0] === 'H:i' ? /^([01]\d|2[0-3]):[0-5]\d$/ : /^\d{4}-\d{2}-\d{2}$/
      return typeof value === 'string' && shape.test(value) && (args[0] === 'H:i' || parseTaipei(value) !== null)
    }
    case 'after_or_equal':
    case 'before_or_equal': {
      const date = parseTaipei(value)
      const other = parseTaipei(dateArgument(args[0]!, data).value)
      if (!date || !other) return false
      return name === 'after_or_equal' ? date >= other : date <= other
    }
    case 'in': return (typeof value === 'string' || typeof value === 'number') && args.includes(String(value))
    case 'regex': {
      const source = args[0]!
      return (typeof value === 'string' || typeof value === 'number')
        && new RegExp(source.slice(1, source.lastIndexOf('/')), 'u').test(String(value))
    }
    case 'email': return typeof value === 'string' && value.length <= 254 && EMAIL.test(value)
    case 'distinct': {
      const others = expand(data, pattern).filter((path) => path !== attribute)
      return !others.some((path) => String(valueAt(data, path)) === String(value))
    }
    case 'alpha_num':
      return (typeof value === 'string' || typeof value === 'number') && /^[\p{L}\p{M}\p{N}]+$/u.test(String(value))
    case 'decimal': {
      if (!isNumeric(value)) return false
      const places = /\.(\d*)/.exec(String(value))?.[1]!.length ?? 0
      const [min, max = min] = args.map(Number)
      return places >= min! && places <= max!
    }
    // A prefix that itself ends in a comma leaves an empty argument behind; it matches nothing.
    case 'starts_with': return args.some((prefix) => prefix !== '' && String(value ?? '').startsWith(prefix))
    case 'max': return measure(value, numeric).size <= Number(args[0])
    case 'min': return measure(value, numeric).size >= Number(args[0])
    case 'size': return measure(value, numeric).size === Number(args[0])
    case 'between': {
      const { size } = measure(value, numeric)
      return size >= Number(args[0]) && size <= Number(args[1])
    }
    default: throw new Error(`Unknown validation rule: ${name}`)
  }
}

/** Runs the rules and returns the errors; empty when the input is valid. */
export async function findErrors(
  data: Data,
  rules: RuleSet,
  messages: Record<string, string> = {},
): Promise<{ errors: ValidationErrors; attributes: [string, Rule[]][] }> {
  const errors: ValidationErrors = {}
  const attributes: [string, Rule[]][] = []

  for (const [pattern, list] of Object.entries(rules)) {
    const parsed = parseRules(list)
    const names = new Set(parsed.map((rule) => rule.name))
    const numeric = [...names].some((name) => NUMERIC.has(name))

    for (const attribute of pattern.includes('*') ? expand(data, pattern) : [pattern]) {
      attributes.push([attribute, parsed])
      const value = valueAt(data, attribute)
      if (names.has('sometimes') && value === MISSING) continue

      const fail = (rule: string, message: string) => {
        const text = messages[`${attribute}.${rule}`] ?? messages[`${pattern}.${rule}`] ?? message
        ;(errors[attribute] ??= []).push(text)
      }

      for (const rule of parsed) {
        if (['nullable', 'sometimes', 'bail'].includes(rule.name)) continue
        const implicit = IMPLICIT.has(rule.name)
        if (!implicit) {
          if (value === MISSING || (typeof value === 'string' && value.trim() === '')) continue
          if (value === null && names.has('nullable')) continue
        }
        if (rule.check) {
          if (rule.check.database && errors[attribute]) continue
          await rule.check(value, (message) => fail(rule.check!.database ?? 'custom', message), attribute, data)
          continue
        }
        if (passes(rule, attribute, pattern, value, numeric, data)) {
          continue
        }
        const name = displayName(attribute, pattern)
        const sized = SIZE_MESSAGES[rule.name as keyof typeof SIZE_MESSAGES]
        fail(rule.name, sized
          ? sized[measure(value, numeric).kind](name, rule.args)
          : MESSAGES[rule.name]!(name, rule.args, data))
        // A missing required value has nothing more to check.
        if (implicit) break
      }
    }
  }
  return { errors, attributes }
}

/** The validated fields, or a 422 naming every field that is wrong. */
export async function validate<T extends Data = Data>(
  data: Data,
  rules: RuleSet,
  messages: Record<string, string> = {},
): Promise<T> {
  const { errors, attributes } = await findErrors(data, rules, messages)
  if (Object.keys(errors).length > 0) throw validationError(errors)

  const result: Data = {}
  const paths = attributes.map(([attribute]) => attribute)
  for (const [attribute, parsed] of attributes) {
    const isPlainArray = parsed.some((rule) => rule.name === 'array' && rule.args.length === 0)
    if (isPlainArray && paths.some((path) => path.startsWith(`${attribute}.`))) continue
    const value = valueAt(data, attribute)
    if (value !== MISSING) setAt(result, attribute, value, data)
  }
  return result as T
}

/** `exists`: a rule whose answer comes from the database. */
export function exists(lookup: (value: any) => Promise<boolean>): CustomRule {
  const rule: CustomRule = async (value, fail, attribute) => {
    const isScalar = typeof value === 'string' || typeof value === 'number'
    if (!isScalar || !await lookup(value)) {
      fail(`The selected ${/\.\d+(\.|$)/.test(attribute) ? attribute : displayName(attribute, '')} is invalid.`)
    }
  }
  rule.database = 'exists'
  return rule
}

/** `unique`: fails when the lookup finds a record. */
export function unique(lookup: (value: any) => Promise<boolean>): CustomRule {
  const rule: CustomRule = async (value, fail, attribute) => {
    if (await lookup(value)) fail(`The ${displayName(attribute, '')} has already been taken.`)
  }
  rule.database = 'unique'
  return rule
}

/** A signature drawn on screen: a PNG as a data URL. Add 'required' or 'nullable' before it. */
export const SIGNATURE_RULES = ['string', 'starts_with:data:image/png;base64,', 'max:3000000'] as const
