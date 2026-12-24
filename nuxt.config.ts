import tailwindcss from '@tailwindcss/vite'
import { ACTIVITY_SEARCH_PATHS } from './shared/constants/activity-search'

const venueOpsSourcePath = '/admin/venue-ops'
const activitySearchPaths = [
  [venueOpsSourcePath, ACTIVITY_SEARCH_PATHS.venueOps],
  ['/admin/operations/activity-search', ACTIVITY_SEARCH_PATHS.operations],
  ['/admin/business/activity-search', ACTIVITY_SEARCH_PATHS.business],
  ['/admin/activity-search', ACTIVITY_SEARCH_PATHS.admin],
] as const

// Sent with every response. /api/** overrides the framing rule below.
const baseSecurityHeaders = {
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
// img-src / frame-src allow any http(s) origin because uploaded files are
// still opened straight from the backend's storage URL.
const pageContentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: http:",
  "font-src 'self' data:",
  "connect-src 'self' blob: data:",
  "frame-src 'self' blob: https: http:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ')

// API responses are data, never documents.
const apiContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'"

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  modules: [
    '@pinia/nuxt',
    'pinia-plugin-persistedstate/nuxt',
    '@vee-validate/nuxt',
    '@nuxtjs/device',
  ],

  css: ['~/assets/css/main.css'],

  components: [
    { path: '~/components', pathPrefix: false },
  ],

  vite: {
    plugins: [tailwindcss()],
  },
  hooks: {
    'pages:extend'(pages) {
      const routes = pages.flatMap((page) => {
        const { name: sourceName, path } = page
        if (!sourceName || (path !== venueOpsSourcePath && !path.startsWith(`${venueOpsSourcePath}/:activityId`))) {
          return [page]
        }

        const suffix = path.slice(venueOpsSourcePath.length)
        return activitySearchPaths.flatMap(([previousBasePath, basePath]) => {
          const routeNamePrefix = basePath.slice(1).replaceAll('/', '-')
          const name = sourceName.replace(/^admin-venue-ops/, routeNamePrefix)
          return [
            { ...page, name, path: `${basePath}${suffix}` },
            { path: `${previousBasePath}${suffix}`, redirect: { name } },
          ]
        })
      })
      pages.splice(0, pages.length, ...routes)
    },
  },

  runtimeConfig: {
    apiBaseUrl: process.env.API_BASE_URL || 'http://127.0.0.1:8000/api',
    public: {
      appName: '松山文創園區場地管理系統',
      idleTimeoutMs: 3600000, // 1 hour
    },
  },

  routeRules: {
    '/admin/**': { ssr: false },
    '/apply/**': { ssr: false },
  },

  nitro: {
    routeRules: {
      '/**': {
        headers: baseSecurityHeaders,
      },
      '/api/**': {
        headers: {
          ...baseSecurityHeaders,
          'X-Frame-Options': 'DENY',
        },
      },
    },
  },

  $production: {
    nitro: {
      routeRules: {
        '/**': {
          headers: { 'Content-Security-Policy': pageContentSecurityPolicy },
        },
        '/api/**': {
          headers: { 'Content-Security-Policy': apiContentSecurityPolicy },
        },
      },
    },
  },
})
