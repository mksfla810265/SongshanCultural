import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

/**
 * Lets `node --test` load the server code as it is written for Nitro: imports
 * without a file extension, the `#shared` alias, and what Nitro itself provides.
 */
const shared = new URL('../../../packages/shared/', import.meta.url)

const nitro = 'data:text/javascript,export const useRuntimeConfig = () => ({})'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '#imports') return nextResolve(nitro, context)
    const url = specifier.startsWith('#shared/')
      ? new URL(specifier.slice('#shared/'.length), shared)
      : /^\.\.?\//.test(specifier) ? new URL(specifier, context.parentURL) : null
    if (url && existsSync(fileURLToPath(`${url}.ts`))) return nextResolve(`${url}.ts`, context)
    return nextResolve(specifier, context)
  },
})
