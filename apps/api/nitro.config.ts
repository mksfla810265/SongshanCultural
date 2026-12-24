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
  // Nitro does not write the alias above into its generated tsconfig.
  typescript: {
    tsConfig: {
      compilerOptions: {
        paths: { '#shared': [sharedDir], '#shared/*': [`${sharedDir}/*`] },
      },
    },
  },

  externals: {
    // Workspace packages are TypeScript source: bundle them instead of copying
    // them into .output/server/node_modules, where Node will not strip types.
    inline: ['@vms/core'],
  },

  // Each value can be set at runtime with NITRO_<NAME>, e.g.
  // NITRO_LARAVEL_JWT_SECRET, NITRO_AUTH_SESSION_TTL_MINUTES.
  runtimeConfig: {
    // Laravel backend, until each route is reimplemented here.
    apiBaseUrl: 'http://127.0.0.1:8000/api',
    // The backend's JWT_SECRET: requests passed on to it carry a short-lived
    // token signed with it (server/utils/laravelToken.ts).
    laravelJwtSecret: '',
    auth: {
      // Same defaults as the Laravel backend (JWT_TTL, LOGIN_*, BCRYPT_ROUNDS).
      sessionTtlMinutes: 480,
      loginMaxAttempts: 5,
      loginLockoutMinutes: 15,
      bcryptRounds: 12,
    },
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
