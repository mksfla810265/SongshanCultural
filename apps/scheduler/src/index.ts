import { Cron } from 'croner'
import { closeDb } from '@vms/core'
import { jobs } from './jobs.ts'

/**
 * Scheduler process. Runs as exactly ONE instance (pm2 fork mode), so a job
 * never runs twice in parallel across processes; `protect` keeps a slow run
 * from overlapping the next one inside this process.
 */

const TIMEZONE = 'Asia/Taipei'

function log(message: string, ...details: unknown[]) {
  console.log(`[scheduler] ${new Date().toISOString()} ${message}`, ...details)
}

const crons = jobs.map((job) => new Cron(
  job.schedule,
  {
    name: job.name,
    timezone: TIMEZONE,
    protect: () => log(`${job.name}: previous run still in progress, skipped`),
    catch: (error) => console.error(`[scheduler] ${new Date().toISOString()} ${job.name} failed:`, error),
  },
  async () => {
    const started = Date.now()
    log(`${job.name}: started`)
    await job.run()
    log(`${job.name}: finished in ${Date.now() - started} ms`)
  },
))

// Cron timers keep the event loop alive; with no job registered nothing would,
// and pm2 would restart the process in a loop.
const keepAlive = setInterval(() => {}, 2 ** 31 - 1)

log(`started with ${crons.length} job(s)`)
for (const cron of crons) {
  log(`${cron.name}: next run ${cron.nextRun()?.toISOString() ?? 'never'}`)
}

let stopping = false

async function shutdown(reason: string) {
  if (stopping) return
  stopping = true
  log(`stopping (${reason})`)

  for (const cron of crons) cron.pause()
  while (crons.some((cron) => cron.isBusy())) {
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  for (const cron of crons) cron.stop()
  clearInterval(keepAlive)
  await closeDb()
  log('stopped')
  // pm2's IPC channel would otherwise keep the process alive until it is killed.
  process.exit(0)
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
// pm2 on Windows cannot send signals; with shutdown_with_message it sends this.
process.on('message', (message) => {
  if (message === 'shutdown') void shutdown('pm2 shutdown message')
})
