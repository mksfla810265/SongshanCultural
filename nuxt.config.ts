import tailwindcss from '@tailwindcss/vite'
import { ACTIVITY_SEARCH_PATHS } from './shared/constants/activity-search'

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
    sessionSecret: process.env.SESSION_SECRET || 'dev-secret-change-in-production',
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
      '/api/**': {
        headers: {
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'DENY',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
        },
      },
    },
  },
})
