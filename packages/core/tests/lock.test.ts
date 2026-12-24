import assert from 'node:assert/strict'
import { after, describe, test } from 'node:test'
import { closeDb, getPool } from '../src/db/client.ts'
import { LockTimeoutError, withNamedLock } from '../src/lock.ts'

// Needs a MySQL/MariaDB server: set DB_* (see .env.example) to run.
const skip = process.env.DB_DATABASE ? false : 'DB_DATABASE not set'

describe('withNamedLock', { skip }, () => {
  after(() => closeDb())

  const name = `vms:test-lock:${process.pid}`

  test('runs the task and returns its result', async () => {
    assert.equal(await withNamedLock(name, 1, async () => 42), 42)
  })

  test('a second holder waits, then times out while the first holds the lock', async () => {
    let release!: () => void
    const held = new Promise<void>((resolve) => { release = resolve })
    let entered!: () => void
    const isHeld = new Promise<void>((resolve) => { entered = resolve })

    const first = withNamedLock(name, 1, async () => {
      entered()
      await held
      return 'first'
    })
    await isHeld

    const started = Date.now()
    await assert.rejects(withNamedLock(name, 1, async () => 'second'), LockTimeoutError)
    assert.ok(Date.now() - started >= 900, 'the second caller should have waited about 1s')

    release()
    assert.equal(await first, 'first')
  })

  test('the lock is free again after the task throws', async () => {
    await assert.rejects(withNamedLock(name, 1, async () => { throw new Error('boom') }), /boom/)
    assert.equal(await withNamedLock(name, 1, async () => 'next'), 'next')
  })

  test('callers run one after another, never at the same time', async () => {
    let running = 0
    let maxRunning = 0
    await Promise.all(Array.from({ length: 5 }, () => withNamedLock(name, 5, async () => {
      running++
      maxRunning = Math.max(maxRunning, running)
      await new Promise((resolve) => setTimeout(resolve, 30))
      running--
    })))
    assert.equal(maxRunning, 1)
  })

  test('more waiting callers than pool connections do not starve the holder', async () => {
    // Each task needs a connection of its own; the pool has 10.
    const results = await Promise.all(Array.from({ length: 25 }, () => withNamedLock(name, 5, async () => {
      const [rows] = await getPool().query('SELECT 1 AS one')
      return (rows as { one: number }[])[0]!.one
    })))
    assert.equal(results.length, 25)
  })
})
