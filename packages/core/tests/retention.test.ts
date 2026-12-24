import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { addMonths, attachmentsPurgedAt, closedAt, retentionEnded } from '../src/retention.ts'

const at = (time: string) => new Date(`${time}+08:00`)

describe('retention', () => {
  test('months are counted in Taipei time and stay in the target month', () => {
    assert.deepEqual(addMonths(at('2026-01-31T00:30:00'), 1), at('2026-02-28T00:30:00'))
    assert.deepEqual(addMonths(at('2024-02-29T09:00:00'), 24), at('2026-02-28T09:00:00'))
    assert.deepEqual(addMonths(at('2026-08-31T23:59:59'), -6), at('2026-02-28T23:59:59'))
    assert.deepEqual(addMonths(at('2026-11-30T12:00:00'), 3), at('2027-02-28T12:00:00'))
  })

  test('a period without a start never ends', () => {
    assert.equal(retentionEnded(null, at('2099-01-01T00:00:00')), false)
    assert.equal(retentionEnded(at('2024-08-01T09:00:00'), at('2026-08-01T08:59:59')), false)
    assert.equal(retentionEnded(at('2024-08-01T09:00:00'), at('2026-08-01T09:00:00')), true)
  })

  test('a purge from before the case was closed again does not count', () => {
    const closure = { status: 'completed', statusOverriddenAt: at('2026-09-20T09:00:00'), updatedAt: null, attachmentsPurgedAt: at('2026-08-01T09:00:00') }
    assert.deepEqual(closedAt(closure), at('2026-09-20T09:00:00'))
    assert.equal(attachmentsPurgedAt(closure), null)
    assert.equal(closedAt({ ...closure, status: 'review-manager' }), null)
    assert.deepEqual(attachmentsPurgedAt({ ...closure, attachmentsPurgedAt: at('2028-09-20T09:00:00') }), at('2028-09-20T09:00:00'))
  })
})
