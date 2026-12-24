/**
 * Makes rich text from the contract editor safe to store: only paragraphs,
 * line breaks, bold, underline and lists survive, without attributes. The
 * result is written from scratch (every other "<" is escaped), so nothing in
 * the input can reach it as markup. No imports, so it can be tested alone.
 */

const ALLOWED = new Set(['p', 'br', 'strong', 'u', 'ul', 'ol', 'li'])

/** Dropped together with what is inside them; other tags only lose the tag itself. */
const DISCARDED = new Set(['script', 'style', 'iframe', 'object', 'svg', 'math'])

const escapeTags = (text: string) => text.replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/** Escapes text taken from HTML, leaving its character references as they are. */
const escapeHtmlText = (text: string) => escapeTags(text.replace(/&(?!(?:[a-z][a-z0-9]{1,31}|#\d{1,7}|#x[\da-f]{1,6});)/gi, '&amp;'))

function fromPlainText(text: string): string {
  return `<p>${escapeTags(text.replaceAll('&', '&amp;')).replace(/\r\n|[\n\r]/g, '<br>')}</p>`
}

function fromHtml(html: string): string {
  const lower = html.toLowerCase()
  const open: string[] = []
  let output = ''
  let at = 0

  const closeThrough = (tag: string) => {
    for (;;) {
      const last = open.pop()
      output += `</${last}>`
      if (last === tag) return
    }
  }

  while (at < html.length) {
    const start = html.indexOf('<', at)
    output += escapeHtmlText(html.slice(at, start < 0 ? undefined : start))
    if (start < 0) break

    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4)
      at = end < 0 ? html.length : end + 3
      continue
    }
    const end = html.indexOf('>', start)
    const match = end < 0 ? null : /^<(\/?)([a-z][a-z0-9]*)|^<[!?]/.exec(lower.slice(start, Math.min(end, start + 32)))
    if (!match) {
      output += '&lt;'
      at = start + 1
      continue
    }

    at = end + 1
    const [, slash, tag] = match
    if (!tag) continue
    if (DISCARDED.has(tag)) {
      const close = slash ? -1 : lower.indexOf(`</${tag}`, at)
      const closeEnd = close < 0 ? -1 : html.indexOf('>', close)
      if (!slash) at = closeEnd < 0 ? html.length : closeEnd + 1
    } else if (tag === 'br') {
      output += '<br>'
    } else if (ALLOWED.has(tag)) {
      if (slash) {
        if (open.includes(tag)) closeThrough(tag)
      } else {
        // A new item or paragraph ends the one before it.
        if ((tag === 'li' || tag === 'p') && open.at(-1) === tag) closeThrough(tag)
        open.push(tag)
        output += `<${tag}>`
      }
    }
  }
  while (open.length > 0) closeThrough(open.at(-1)!)
  return output.trim()
}

/** Null when there is no text in it. */
export function sanitizeRichText(value: unknown): string | null {
  const input = typeof value === 'string' ? value.trim() : ''
  const html = /<[a-z/!?]/i.test(input) ? fromHtml(input) : fromPlainText(input)
  const text = html.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
  return text.trim() === '' ? null : html
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** The text of stored rich text, without markup. */
export function plainTextOf(html: string): string {
  return html
    .replace(/<br>|<\/(?:p|li)>/g, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (reference, hex, decimal, name) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? reference
      const code = hex ? Number.parseInt(hex, 16) : Number(decimal)
      return code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : ''
    })
    .trim()
}
