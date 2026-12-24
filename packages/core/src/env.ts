/**
 * Settings read from the environment of whichever process loads @vms/core
 * (apps/api, apps/scheduler, drizzle-kit). Names follow the Laravel backend's
 * .env so one set of values serves both while the backend is being replaced.
 */

export class MissingSettingError extends Error {
  constructor(name: string) {
    super(`Environment variable ${name} is not set.`)
    this.name = 'MissingSettingError'
  }
}

function optional(name: string): string | undefined {
  const value = process.env[name]?.trim()
  return value ? value : undefined
}

function required(name: string): string {
  const value = optional(name)
  if (value === undefined) throw new MissingSettingError(name)
  return value
}

export interface DatabaseSettings {
  host: string
  port: number
  database: string
  user: string
  password: string
}

export function databaseSettings(): DatabaseSettings {
  return {
    host: optional('DB_HOST') ?? '127.0.0.1',
    port: Number(optional('DB_PORT') ?? 3306),
    database: required('DB_DATABASE'),
    user: required('DB_USERNAME'),
    password: process.env.DB_PASSWORD ?? '',
  }
}

export type BlobSettings =
  // Local development and tests: Azurite (or any account) by connection string.
  | { kind: 'connection-string'; connectionString: string }
  // Azure VM: the VM's managed identity. clientId selects a user-assigned identity.
  | { kind: 'managed-identity'; accountUrl: string; clientId?: string }

export function blobSettings(): BlobSettings {
  const connectionString = optional('AZURE_STORAGE_CONNECTION_STRING')
  if (connectionString) return { kind: 'connection-string', connectionString }

  return {
    kind: 'managed-identity',
    accountUrl: required('AZURE_STORAGE_ACCOUNT_URL'),
    clientId: optional('AZURE_CLIENT_ID'),
  }
}
