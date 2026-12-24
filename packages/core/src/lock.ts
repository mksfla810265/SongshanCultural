import type { PoolConnection } from 'mysql2/promise'
import { getPool } from './db/client.ts'

export class LockTimeoutError extends Error {
  constructor(name: string, waitSeconds: number) {
    super(`Could not acquire lock "${name}" within ${waitSeconds}s.`)
    this.name = 'LockTimeoutError'
  }
}

/**
 * Runs `task` while holding a MySQL named lock, so only one holder runs at a
 * time across every API worker and the scheduler.
 *
 * Replaces Laravel's Cache::lock(name, ttl)->block(wait, ...). A named lock is
 * held by the connection that took it, so that connection is kept aside for
 * the whole task, and MySQL frees the lock by itself if this process dies.
 * The task makes its own queries through the pool as usual.
 */
export async function withNamedLock<T>(
  name: string,
  waitSeconds: number,
  task: () => Promise<T>,
): Promise<T> {
  if (name.length === 0 || name.length > 64) {
    throw new RangeError('A MySQL lock name must be 1 to 64 characters long.')
  }

  const connection: PoolConnection = await getPool().getConnection()
  try {
    const [rows] = await connection.query('SELECT GET_LOCK(?, ?) AS acquired', [name, waitSeconds])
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
