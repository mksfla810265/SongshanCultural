/**
 * Upload rules. No imports on purpose, so they can be unit-tested alone.
 *
 * The browser-declared MIME type and the file name are both chosen by the
 * sender, so neither is trusted by itself: the extension selects what the
 * file is allowed to be, and the leading bytes must agree with it.
 */

export const MAX_UPLOAD_FILE_SIZE = 25 * 1024 * 1024

/** One file per request, plus form fields and multipart framing. */
export const MAX_UPLOAD_REQUEST_SIZE = MAX_UPLOAD_FILE_SIZE + 1024 * 1024

export const ALLOWED_UPLOAD_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
])

type ContentKind = 'image' | 'pdf' | 'office' | 'text'

/** Extension -> what the content must be, and the MIME type recorded for it. */
const EXTENSION_RULES = new Map<string, { kind: ContentKind; mimeType: string }>([
  ['jpg', { kind: 'image', mimeType: 'image/jpeg' }],
  ['jpeg', { kind: 'image', mimeType: 'image/jpeg' }],
  ['png', { kind: 'image', mimeType: 'image/png' }],
  ['gif', { kind: 'image', mimeType: 'image/gif' }],
  ['webp', { kind: 'image', mimeType: 'image/webp' }],
  ['pdf', { kind: 'pdf', mimeType: 'application/pdf' }],
  ['doc', { kind: 'office', mimeType: 'application/msword' }],
  ['docx', { kind: 'office', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }],
  ['xls', { kind: 'office', mimeType: 'application/vnd.ms-excel' }],
  ['xlsx', { kind: 'office', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }],
  ['ppt', { kind: 'office', mimeType: 'application/vnd.ms-powerpoint' }],
  ['pptx', { kind: 'office', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }],
  ['txt', { kind: 'text', mimeType: 'text/plain' }],
  ['csv', { kind: 'text', mimeType: 'text/csv' }],
])

/**
 * Server-side script extensions. Some web servers run a file based on any
 * dot-separated part of its name, not only the last one.
 */
const SCRIPT_EXTENSION = /^(?:php\d*|phtml|phar|pht|phps|asp|aspx|ashx|asa|cer|jsp|jspx|cgi|shtml|htaccess)$/i

const INVALID_FILENAME_CHARS = /[\\/\u0000-\u001f\u007f]/
const MAX_FILENAME_LENGTH = 255
const PDF_HEADER_WINDOW = 1024
const TEXT_SAMPLE_SIZE = 8192

function hasBytes(data: Uint8Array, bytes: readonly number[], offset = 0): boolean {
  return data.length >= offset + bytes.length && bytes.every((byte, index) => data[offset + index] === byte)
}

function ascii(text: string): number[] {
  return Array.from(text, (char) => char.charCodeAt(0))
}

function detectImageType(data: Uint8Array): string | null {
  if (hasBytes(data, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (hasBytes(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (hasBytes(data, ascii('GIF87a')) || hasBytes(data, ascii('GIF89a'))) return 'image/gif'
  if (hasBytes(data, ascii('RIFF')) && hasBytes(data, ascii('WEBP'), 8)) return 'image/webp'
  return null
}

function isPdf(data: Uint8Array): boolean {
  const header = ascii('%PDF-')
  const lastStart = Math.min(data.length, PDF_HEADER_WINDOW) - header.length
  for (let offset = 0; offset <= lastStart; offset++) {
    if (hasBytes(data, header, offset)) return true
  }
  return false
}

function isOfficeDocument(data: Uint8Array): boolean {
  // Legacy binary formats (OLE2 compound file) or OOXML (ZIP container).
  return hasBytes(data, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
    || hasBytes(data, [0x50, 0x4b, 0x03, 0x04])
}

function isText(data: Uint8Array): boolean {
  // UTF-16 exports (for example Excel "Unicode text") legitimately hold NUL bytes.
  if (hasBytes(data, [0xff, 0xfe]) || hasBytes(data, [0xfe, 0xff])) return true
  return !data.subarray(0, TEXT_SAMPLE_SIZE).includes(0)
}

export interface UploadPart {
  filename: string
  type?: string
  data: Uint8Array
}

export type UploadInspection =
  | { ok: true; mimeType: string }
  | { ok: false; message: string }

/**
 * Decides whether an uploaded file part may be forwarded to the backend.
 * On success, `mimeType` is derived from the verified content and extension
 * and should replace the type the client declared.
 */
export function inspectUploadPart(part: UploadPart): UploadInspection {
  const { filename, data } = part
  const reject = (message: string): UploadInspection => ({ ok: false, message })

  if (filename.length > MAX_FILENAME_LENGTH || INVALID_FILENAME_CHARS.test(filename)) {
    return reject('檔名包含不允許的字元或長度過長')
  }

  const nameParts = filename.split('.')
  const extension = nameParts.length > 1 ? nameParts.pop()!.toLowerCase() : ''
  const rule = EXTENSION_RULES.get(extension)
  if (!rule || !nameParts[0] || nameParts.slice(1).some((part) => SCRIPT_EXTENSION.test(part))) {
    return reject(`不支援的檔案格式: ${filename}`)
  }

  const declaredType = part.type ?? 'application/octet-stream'
  if (!ALLOWED_UPLOAD_MIME_TYPES.has(declaredType)) {
    return reject(`不支援的檔案類型: ${declaredType}`)
  }

  if (data.length > MAX_UPLOAD_FILE_SIZE) {
    return reject(`檔案大小超過限制 (最大 25MB): ${filename}`)
  }

  const mismatch = () => reject(`檔案內容與副檔名不符: ${filename}`)
  switch (rule.kind) {
    case 'image': {
      // A PNG saved as .jpg is harmless; record what the bytes really are.
      const imageType = detectImageType(data)
      return imageType ? { ok: true, mimeType: imageType } : mismatch()
    }
    case 'pdf':
      return isPdf(data) ? { ok: true, mimeType: rule.mimeType } : mismatch()
    case 'office':
      return isOfficeDocument(data) ? { ok: true, mimeType: rule.mimeType } : mismatch()
    case 'text':
      return isText(data) ? { ok: true, mimeType: rule.mimeType } : mismatch()
  }
}
