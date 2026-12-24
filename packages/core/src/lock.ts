import type { PoolConnection } from 'mysql2/promise'
import { getPool } from './db/client.ts'

export class LockTimeoutError extends Error {
  constructor(name: string, waitSeconds: number) {
    super(`Could not acquire lock "${name}" within ${waitSeconds}s.`)
    this.name = 'LockTimeoutError'
  }
}

/** The last holder or waiter of each lock in this process. */
const queues = new Map<string, Promise<void>>()

/** Resolves to false when `turn` does not come within `ms`. */
async function comesWithin(turn: Promise<void>, ms: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), ms) })
  try {
    return await Promise.race([turn.then(() => true), timeout])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Runs `task` while holding a MySQL named lock, so only one holder runs at a
 * time across every API worker and the scheduler.
 *
 * A named lock is held by the connection that took it, so that connection is kept aside for
 * the whole task, and MySQL frees the lock by itself if this process dies.
 * The task makes its own queries through the pool as usual.
 *
 * Callers in the same process queue here first, without a connection. If each
 * waited in the database, a handful of them would take the whole pool and
 * leave none for the holder's own queries. For the same reason a task must
 * not ask for a lock it already holds: it would wait for itself.
 */
export async function withNamedLock<T>(
  name: string,
  waitSeconds: number,
  task: () => Promise<T>,
): Promise<T> {
  if (name.length === 0 || name.length > 64) {
    throw new RangeError('A MySQL lock name must be 1 to 64 characters long.')
  }

  const deadline = Date.now() + waitSeconds * 1000
  const previous = queues.get(name) ?? Promise.resolve()
  let leave!: () => void
  const left = new Promise<void>((resolve) => { leave = resolve })
  // Also covers giving up below: the next caller still waits for `previous`.
  const queue = previous.then(() => left)
  queues.set(name, queue)

  try {
    if (!await comesWithin(previous, waitSeconds * 1000)) {
      throw new LockTimeoutError(name, waitSeconds)
    }
    return await holdLock(name, waitSeconds, Math.max(0, (deadline - Date.now()) / 1000), task)
  } finally {
    leave()
    if (queues.get(name) === queue) queues.delete(name)
  }
}

async function holdLock<T>(
  name: string,
  waitSeconds: number,
  remainingSeconds: number,
  task: () => Promise<T>,
): Promise<T> {
  const connection: PoolConnection = await getPool().getConnection()
  try {
    const [rows] = await connection.query('SELECT GET_LOCK(?, ?) AS acquired', [name, remainingSeconds])
    const acquired = (rows as Array<{ acquired: number | null }>)[0]?.acquired
    if (acquired !== 1) {
      // 0 = timed out; NULL = error (e.g. the wait was interrupted).
      throw new LockTimeoutError(name, waitSeconds)
    }

    try {
      return await task()
    } finally {
      await connection.query('SELECT RELEASE_LOCK(?)', [name])
    }
  } finally {
    connection.release()
  }
}
