import { createError } from 'h3'

/** Error responses in the shape the pages read: message, code and field errors under data. */

export type ValidationErrors = Record<string, string[]>

export function httpError(statusCode: number, message: string, extra: Record<string, unknown> = {}) {
  return createError({ statusCode, message, data: { message, ...extra } })
}

/** 422 with messages per field. The headline is the first message unless given. */
export function validationError(errors: ValidationErrors, headline?: string) {
  const messages = Object.values(errors).flat()
  const more = messages.length - 1
  const message = headline
    ?? `${messages[0] ?? '輸入資料不正確'}${more > 0 ? ` (and ${more} more ${more === 1 ? 'error' : 'errors'})` : ''}`
  return httpError(422, message, { errors })
}

export function notFound() {
  return httpError(404, '資源不存在')
}

export function forbidden(message = '權限不足') {
  return httpError(403, message)
}
