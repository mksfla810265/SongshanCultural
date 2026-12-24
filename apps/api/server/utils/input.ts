import type { H3Event } from 'h3'
import { createError, getQuery, readBody } from 'h3'

/**
 * Request input as the handlers expect it: surrounding whitespace removed and
 * empty strings read as null, so "not filled in" has a single form. Every
 * validation rule relies on it.
 */

export type Input = Record<string, any>

/** Passwords are taken exactly as typed. */
const UNTRIMMED_KEYS = new Set(['current_password', 'password', 'password_confirmation'])

// Whitespace plus the invisible characters that survive a copy and paste.
const BLANK = '[\\s\\0\\u00ad\\u034f\\u061c\\u115f\\u1160\\u17b4\\u17b5\\u180e\\u200b-\\u200f\\u2060-\\u206f\\u2800\\u3164\\ufeff\\uffa0]'
const LEADING = new RegExp(`^${BLANK}+`)

function trim(value: string): string {
  const start = value.replace(LEADING, '')
  // Walk back from the end: a trailing "+$" pattern is quadratic on long runs.
  let end = start.length
  const blank = new RegExp(BLANK)
  while (end > 0 && blank.test(start[end - 1]!)) end--
  return start.slice(0, end)
}

export function normalizeInput(value: unknown, key = ''): any {
  if (typeof value === 'string') {
    const text = UNTRIMMED_KEYS.has(key) ? value : trim(value)
    return text === '' ? null : text
  }
  if (Array.isArray(value)) return value.map((item) => normalizeInput(item))
  if (value && typeof value === 'object') {
    // Assigning "__proto__" would replace the prototype instead of adding a key.
    return Object.fromEntries(Object.entries(value)
      .filter(([name]) => name !== '__proto__')
      .map(([name, item]) => [name, normalizeInput(item, name)]))
  }
  return value
}

export function isRecord(value: unknown): value is Input {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The query string, normalised. */
export function queryInput(event: H3Event): Input {
  return normalizeInput(getQuery(event))
}

/** The JSON body, normalised; {} when there is none. Read once per request. */
export async function bodyInput(event: H3Event): Promise<Input> {
  if (event.context.bodyInput) return event.context.bodyInput as Input

  let body: unknown
  try {
    body = await readBody(event)
  } catch {
    throw createError({ statusCode: 400, message: '請求內容格式錯誤' })
  }
  const input = isRecord(body) ? normalizeInput(body) as Input : {}
  event.context.bodyInput = input
  return input
}

/** A numeric route parameter, or null. Ids are positive integers; anything else names no record. */
export function toId(value: unknown): number | null {
  const text = typeof value === 'number' ? String(value) : value
  if (typeof text !== 'string' || !/^\d{1,16}$/.test(text)) return null
  const id = Number(text)
  return id > 0 && Number.isSafeInteger(id) ? id : null
}
