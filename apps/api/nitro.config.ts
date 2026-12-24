import { fileURLToPath } from 'node:url'
import { defineNitroConfig } from 'nitropack/config'
import { apiContentSecurityPolicy, apiSecurityHeaders } from '../../packages/shared/http/securityHeaders'

const sharedDir = fileURLToPath(new URL('../../packages/shared', import.meta.url)).replaceAll('\\', '/')

export default defineNitroConfig({
  compatibilityDate: '2025-07-15',
  srcDir: 'server',

  // Same alias and auto-imports the page app gets from Nuxt's shared directory.
  alias: {
    '#shared': sharedDir,
  },
  imports: {
    dirs: [`${sharedDir}/utils`, `${sharedDir}/types`],
  },

  externals: {
    // Workspace packages are TypeScript source: bundle them instead of copying
    // them into .output/server/node_modules, where Node will not strip types.
    inline: ['@vms/core'],
  },

  runtimeConfig: {
    // Laravel backend, until each route is reimplemented here.
    // Override at runtime with NITRO_API_BASE_URL.
    apiBaseUrl: 'http://127.0.0.1:8000/api',
  },

  routeRules: {
    '/**': {
      headers: {
        ...apiSecurityHeaders,
        'Content-Security-Policy': apiContentSecurityPolicy,
      },
    },
  },
})
