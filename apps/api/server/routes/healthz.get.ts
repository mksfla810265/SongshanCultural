import { getPool } from '@vms/core'
import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'

/**
 * For deploy.sh: tells which release is answering, and fails when the database
 * cannot be reached. It is outside /api, so it needs no session, and the
 * reverse proxy (which sends only /api here) does not expose it.
 */
export default defineEventHandler(async (event) => {
  await getPool().query('SELECT 1')
  return { release: useRuntimeConfig(event).release }
})
