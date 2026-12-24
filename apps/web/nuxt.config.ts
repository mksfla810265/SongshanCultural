import tailwindcss from '@tailwindcss/vite'
import { ACTIVITY_SEARCH_PATHS } from '../../packages/shared/constants/activity-search'
import {
  apiContentSecurityPolicy,
  apiSecurityHeaders,
  baseSecurityHeaders,
  pageContentSecurityPolicy,
} from '../../packages/shared/http/securityHeaders'

const venueOpsSourcePath = '/admin/venue-ops'
const activitySearchPaths = [
  [venueOpsSourcePath, ACTIVITY_SEARCH_PATHS.venueOps],
  ['/admin/operations/activity-search', ACTIVITY_SEARCH_PATHS.operations],
  ['/admin/business/activity-search', ACTIVITY_SEARCH_PATHS.business],
  ['/admin/activity-search', ACTIVITY_SEARCH_PATHS.admin],
] as const

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  // packages/shared is used by the API too. Pointing Nuxt's shared directory
  // there keeps the #shared alias and the shared/utils + shared/types
  // auto-imports working in the page app.
  dir: {
    shared: '../../packages/shared',
  },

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
    // Origin of the API process (apps/api). /api/** is forwarded there, see
    // server/api/[...path].ts. Override at runtime with NUXT_API_ORIGIN.
    apiOrigin: 'http://127.0.0.1:3001',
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
      // Responses forwarded from the API carry the API's own headers; these
      // apply until they do (e.g. when the API process cannot be reached).
      '/api/**': {
        headers: apiSecurityHeaders,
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
