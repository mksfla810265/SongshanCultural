/**
 * Response headers for the page app (apps/web) and the API (apps/api).
 * Both processes serve one origin, so they share a single definition.
 * No imports on purpose: build configs load this file directly.
 */

// Sent with every response. The API replaces the framing rule (see apiSecurityHeaders).
export const baseSecurityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}

// Page policy, production builds only (the dev server relies on inline module
// scripts and a websocket on another port). Nuxt's own bootstrap script is
// inline, so 'unsafe-inline' stays in script-src; script-src-attr closes the
// part of it that injected markup would use (onerror=, onclick=, ...).
// 'wasm-unsafe-eval' permits WebAssembly only (zip.js ships a wasm codec for
// the case-closure archive); JavaScript eval stays blocked.
// Uploaded files are served by the API on this origin (/api/files/{id}/view),
// so images and frames need nothing beyond 'self' (blob:/data: for previews
// made in the browser).
export const pageContentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' blob: data:",
  "frame-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ')

// API responses are data, never documents.
export const apiContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'"

export const apiSecurityHeaders = {
  ...baseSecurityHeaders,
  'X-Frame-Options': 'DENY',
}
