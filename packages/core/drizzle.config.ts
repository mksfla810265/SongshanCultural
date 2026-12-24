import { defineConfig } from 'drizzle-kit'

// drizzle-kit does not read .env by itself.
try {
  process.loadEnvFile()
} catch {
  // No .env: the variables come from the environment.
}

export default defineConfig({
  dialect: 'mysql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME || 'root',
    // drizzle-kit refuses an empty string; leave it out for a passwordless user.
    password: process.env.DB_PASSWORD || undefined,
    database: process.env.DB_DATABASE || 'vms',
  },
  // Laravel's own bookkeeping tables are not part of the application schema.
  tablesFilter: [
    '!migrations',
    '!cache',
    '!cache_locks',
    '!jobs',
    '!job_batches',
    '!failed_jobs',
    '!sessions',
    '!password_reset_tokens',
  ],
})
