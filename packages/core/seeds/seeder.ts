import type { Database } from '../src/db/client.ts'

export interface Seeder {
  /** Name given on the command line. */
  name: string
  description: string
  /** Writes the data and returns a one-line summary. */
  run(db: Database): Promise<string>
}

/** Laravel's default cost (BCRYPT_ROUNDS); login rehashes if the API uses another. */
export const BCRYPT_ROUNDS = 12
