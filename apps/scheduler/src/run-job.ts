import { Cron } from 'croner'
import { closeDb } from '@vms/core'
import { jobs } from './jobs.ts'

/**
 * Runs one job right away and exits, without waiting for its schedule.
 *
 *   npm run job -- <job-name>   run the job once
 *   npm run job -- --list       show every job's schedule and next runs
 *
 * For trying a job locally, or re-running one by hand on the server. The
 * scheduler process may run the same job at the same moment, so a job that
 * must never overlap takes a named lock itself (withNamedLock in @vms/core).
 */

const TIMEZONE = 'Asia/Taipei'
const taipei = (date: Date) => date.toLocaleString('sv-SE', { timeZone: TIMEZONE })

const arg = process.argv[2]

if (arg === '--list') {
  if (jobs.length === 0) console.log('No jobs registered yet.')
  for (const job of jobs) {
    const next = new Cron(job.schedule, { timezone: TIMEZONE, paused: true }).nextRuns(3)
    console.log(`${job.name}  [${job.schedule}]  next: ${next.map(taipei).join(' | ')}`)
  }
  process.exit(0)
}

const job = jobs.find((candidate) => candidate.name === arg)
if (!job) {
  console.error(arg ? `Unknown job "${arg}".` : 'Usage: npm run job -- <job-name> | --list')
  console.error(`Available: ${jobs.map((candidate) => candidate.name).join(', ') || '(none yet)'}`)
  process.exit(1)
}

const started = Date.now()
try {
  console.log(`${job.name}: started`)
  await job.run()
  console.log(`${job.name}: finished in ${Date.now() - started} ms`)
} catch (error) {
  console.error(`${job.name}: failed`, error)
  process.exitCode = 1
} finally {
  await closeDb()
}
