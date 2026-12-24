import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import { closeDb, getBlobService, getDb, getPool, type ContainerClient } from '@vms/core'

/**
 * The jobs work on whole tables and containers, so the tests never run them on
 * the configured ones: they create their own database on the same server and
 * their own containers, and delete both afterwards.
 */

export const skip = process.env.DB_DATABASE && process.env.AZURE_STORAGE_CONNECTION_STRING
  ? false
  : 'DB_DATABASE or AZURE_STORAGE_CONNECTION_STRING not set'

export async function createTestDatabase(): Promise<() => Promise<void>> {
  const name = `vms_test_${randomBytes(6).toString('hex')}`
  await getPool().query(`CREATE DATABASE ${name} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
  await closeDb()
  process.env.DB_DATABASE = name
  await migrate(getDb(), { migrationsFolder: fileURLToPath(new URL('../../../packages/core/drizzle', import.meta.url)) })
  return async () => {
    await getPool().query(`DROP DATABASE ${name}`)
    await closeDb()
  }
}

export async function createTestContainer(): Promise<ContainerClient> {
  const container = getBlobService().getContainerClient(`test-${randomBytes(6).toString('hex')}`)
  await container.create()
  return container
}

export async function putFile(container: ContainerClient, path: string, content = 'x') {
  await container.getBlockBlobClient(path).uploadData(Buffer.from(content))
}

export async function blobNames(container: ContainerClient): Promise<string[]> {
  const names: string[] = []
  for await (const blob of container.listBlobsFlat()) names.push(blob.name)
  return names.sort()
}
