import DOMPurify from 'dompurify'

/** What the limited rich-text editor can produce: bold, underline and lists. */
const ALLOWED_TAGS = ['p', 'br', 'strong', 'b', 'u', 'ul', 'ol', 'li']

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Makes stored rich text safe to render with `v-html`.
 *
 * The editor's format restrictions only apply in the browser of whoever typed
 * the text; what comes back from the API is untrusted HTML. Everything outside
 * the editor's own tag set, and every attribute, is removed.
 */
export function sanitizeRichText(html: string | null | undefined): string {
  if (!html) return ''

  // No DOM available (server rendering): show the markup as plain text.
  if (!DOMPurify.isSupported) return escapeHtml(html)

  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: [],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  })
}
