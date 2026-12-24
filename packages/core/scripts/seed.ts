/**
 * Writes the base data a new database needs (php artisan db:seed).
 *
 *   npm run db:seed -w @vms/core                      # users, venue-equipment, venue-power-supplies
 *   npm run db:seed -w @vms/core -- business-verify   # only the seeders named
 *   npm run db:seed -w @vms/core -- --list
 *
 * Uses DB_* (and AZURE_STORAGE_* for business-verify) from packages/core/.env.
 */
import { closeDb, getDb } from '../src/db/client.ts'
import { DEFAULT_SEEDERS, SEEDERS } from '../seeds/index.ts'

const args = process.argv.slice(2)

if (args.includes('--list')) {
  for (const seeder of SEEDERS) {
    const marker = DEFAULT_SEEDERS.includes(seeder.name) ? '*' : ' '
    console.log(`${marker} ${seeder.name.padEnd(22)} ${seeder.description}`)
  }
  console.log('\n* 不指定名稱時執行')
  process.exit(0)
}

const names = args.length ? args : DEFAULT_SEEDERS
const unknown = names.filter((name) => !SEEDERS.some((seeder) => seeder.name === name))
if (unknown.length) {
  console.error(`沒有這個 seeder：${unknown.join(', ')}（npm run db:seed -w @vms/core -- --list 列出全部）`)
  process.exit(2)
}

const db = getDb()
try {
  for (const name of names) {
    const seeder = SEEDERS.find((candidate) => candidate.name === name)!
    console.log(`${name}: ${await seeder.run(db)}`)
  }
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  await closeDb()
}
