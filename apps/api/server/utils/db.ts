import { getDb, InvalidSignatureError, signatureTransaction, type SignatureTx, type Tx } from '@vms/core'
import { validationError } from './errors'

export type { Db, Tx, SignatureTx } from '@vms/core'

export async function withSignatures<T>(userId: number, task: (tx: SignatureTx) => Promise<T>): Promise<T> {
  try {
    return await signatureTransaction(userId, task)
  } catch (error) {
    if (error instanceof InvalidSignatureError) throw validationError({ signature: [error.message] })
    throw error
  }
}

export function transaction<T>(task: (tx: Tx) => Promise<T>): Promise<T> {
  return getDb().transaction(task)
}
