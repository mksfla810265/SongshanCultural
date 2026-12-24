import { LockTimeoutError, withNamedLock } from '@vms/core'
import { httpError } from './errors'

/** Runs the task while holding a lock shared by all workers; 503 with the message when it stays taken for 10 seconds. */
export async function withLock<T>(name: string, busyMessage: string, task: () => Promise<T>): Promise<T> {
  try {
    return await withNamedLock(name, 10, task)
  } catch (error) {
    if (error instanceof LockTimeoutError) throw httpError(503, busyMessage)
    throw error
  }
}
