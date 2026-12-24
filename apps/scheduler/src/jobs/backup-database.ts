import { spawn } from 'node:child_process'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createGzip } from 'node:zlib'
import { CONTAINERS, databaseSettings, getContainer, toTaipeiDateTime, type ContainerClient } from '@vms/core'
import type { Job } from '../jobs.ts'

/** The newest backups are all kept: 28 hours at one every 2 hours. */
const KEEP_NEWEST = 14

/** Of older ones, the last backup of each day is kept, for this many days. */
const KEEP_DAYS = 30

/**
 * Dumps the database to the backups container every 2 hours (資安基準：每 2 小時
 * 自動備份), as <database>/<YYYYMMDD_HHMMSS>.sql.gz in Taipei time.
 */
export const backupDatabase: Job = {
  name: 'backup-database',
  schedule: '0 */2 * * *', // every 2 hours
  async run() {
    const { name, size, removed } = await backUp()
    console.log(`[backup-database] ${name} (${size} bytes), ${removed.length} old backup(s) deleted`)
  },
}

export async function backUp(now = new Date(), container: ContainerClient = getContainer(CONTAINERS.backups)) {
  const { database } = databaseSettings()
  const name = `${database}/${toTaipeiDateTime(now).replace(/[-:]/g, '').replace(' ', '_')}.sql.gz`
  const blob = container.getBlockBlobClient(name)

  // The blob only comes into being when the stream ends well: a dump that
  // fails half-way leaves nothing behind and no older backup is deleted.
  await pipeline(Readable.from(dump()), createGzip(), async (compressed) => {
    await blob.uploadStream(Readable.from(compressed), undefined, undefined, {
      blobHTTPHeaders: { blobContentType: 'application/gzip' },
    })
  })

  const backups: string[] = []
  for await (const item of container.listBlobsFlat({ prefix: `${database}/` })) backups.push(item.name)
  const removed = expiredBackups(backups)
  for (const old of removed) await container.getBlobClient(old).deleteIfExists()
  return { name, size: (await blob.getProperties()).contentLength ?? 0, removed }
}

/** The backups to delete, going by the time in their names. Anything not named like a backup is left alone. */
export function expiredBackups(names: readonly string[]): string[] {
  const newestFirst = names.filter((name) => /\/\d{8}_\d{6}\.sql\.gz$/.test(name)).sort().reverse()
  const lastOfDay = new Map<string, string>()
  for (const name of newestFirst) {
    const day = name.slice(0, name.lastIndexOf('_'))
    if (!lastOfDay.has(day)) lastOfDay.set(day, name)
  }
  // Days with a backup, not calendar days: after a long pause the old ones are all there is.
  const kept = new Set([...newestFirst.slice(0, KEEP_NEWEST), ...[...lastOfDay.values()].slice(0, KEEP_DAYS)])
  return newestFirst.filter((name) => !kept.has(name))
}

/** The output of mariadb-dump; throws when it fails. */
async function* dump(): AsyncGenerator<Buffer> {
  const { host, port, user, password, database } = databaseSettings()
  const command = process.env.MYSQLDUMP_PATH?.trim() || 'mariadb-dump'
  const child = spawn(command, [
    `--host=${host}`, `--port=${port}`, `--user=${user}`,
    '--single-transaction', '--routines', '--default-character-set=utf8mb4', database,
  ], {
    // The password goes through the environment: arguments show in the process list.
    env: { ...process.env, MYSQL_PWD: password },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  let problem = ''
  child.stderr.setEncoding('utf8').on('data', (text: string) => { problem = (problem + text).slice(-2000) })
  const closed = new Promise<number | null>((resolve, reject) => {
    child.once('error', (error) => reject(new Error(`Could not run ${command}: set MYSQLDUMP_PATH (${error.message})`)))
    child.once('close', resolve)
  })
  closed.catch(() => {}) // Reported below; without a handler here Node would end the process first.

  try {
    yield* child.stdout
    const code = await closed
    if (code !== 0) throw new Error(`${command} exited with ${code}: ${problem.trim()}`)
  } finally {
    child.kill()
  }
}
