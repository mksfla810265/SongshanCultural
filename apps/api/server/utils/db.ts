import { getDb, type Tx } from '@vms/core'

export type { Db, Tx } from '@vms/core'

export function transaction<T>(task: (tx: Tx) => Promise<T>): Promise<T> {
  return getDb().transaction(task)
}
