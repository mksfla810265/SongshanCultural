import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { generateApplicantPassword } from '../server/services/applicantPassword.ts'
import { allowedTransitions, canReopen, closureStatus, reopenUntil } from '../server/services/caseClosureStatus.ts'
import { scheduledDates, stageLabel } from '../server/services/doorAccessSchedule.ts'
import { failedKeys, inspectionNumber, latestInspections } from '../server/services/safetyInspections.ts'
import { rangesOverlap } from '../server/services/venueBookings.ts'

const manager = { id: 1, roles: ['operations_manager'] }
const handler = { id: 2, roles: ['operations_staff'] }
const colleague = { id: 3, roles: ['operations_staff'] }

const caseWith = (status, { applicationStatus = 'approved', closedAt = new Date(), ...closure } = {}) => ({
  application: { id: 1, status: applicationStatus },
  closure: status === undefined ? null : { id: 1, status, statusOverriddenAt: closedAt, updatedAt: closedAt, ...closure },
  approvals: [],
  assignments: [{ row: { assigneeId: handler.id } }],
})

describe('closing a case', () => {
  test('starts with the handler once somebody is assigned', () => {
    assert.equal(closureStatus(caseWith(undefined)), 'review-handler')
    assert.equal(closureStatus({ ...caseWith(undefined), assignments: [] }), 'pending')
    assert.equal(closureStatus(caseWith('review-final')), 'review-manager')
    assert.equal(closureStatus(caseWith(undefined, { applicationStatus: 'closed' })), 'completed')
  })

  test('only the assigned handler sends it on, only managers close it', () => {
    assert.deepEqual(allowedTransitions(caseWith('review-handler'), handler), ['review-manager'])
    assert.deepEqual(allowedTransitions(caseWith('review-handler'), colleague), [])
    assert.deepEqual(allowedTransitions(caseWith('review-manager'), handler), [])
    assert.deepEqual(allowedTransitions(caseWith('review-manager'), manager), ['review-handler', 'completed'])
    assert.deepEqual(allowedTransitions({ ...caseWith('review-handler'), assignments: [] }, manager), [])
  })

  test('can be reopened for three months', () => {
    const closed = (closedAt) => caseWith('completed', { applicationStatus: 'closed', closedAt: new Date(closedAt) })
    assert.equal(reopenUntil(closed('2026-11-30T10:00:00+08:00').closure).toISOString(), '2027-02-28T02:00:00.000Z')
    assert.equal(canReopen(closed(Date.now() - 80 * 86_400_000).closure), true)
    assert.equal(canReopen(closed(Date.now() - 100 * 86_400_000).closure), false)
    assert.deepEqual(allowedTransitions(closed(Date.now()), manager), ['review-manager'])
    assert.deepEqual(allowedTransitions(closed(Date.now() - 100 * 86_400_000), manager), [])
  })
})

describe('days with door access', () => {
  const range = (start, end = start) => ({ start, end })
  const period = {
    venueId: 'warehouse-1', moveIn: range('2027-03-01', '2027-03-02'), activity: range('2027-03-02', '2027-03-03'), moveOut: range('2027-03-03'),
  }

  test('a day can have several stages', () => {
    const dates = scheduledDates({ venueApplicationDates: [period] }, 'warehouse-1')
    assert.deepEqual([...dates], [['2027-03-01', ['moveIn']], ['2027-03-02', ['moveIn', 'activity']], ['2027-03-03', ['activity', 'moveOut']]])
    assert.equal(stageLabel(dates.get('2027-03-02')), '進場／活動')
  })

  test('other venues have none', () => {
    assert.equal(scheduledDates({ venueApplicationDates: [period], venueIds: ['warehouse-1'] }, 'warehouse-2').size, 0)
    assert.equal(scheduledDates(null, 'warehouse-1').size, 0)
  })
})

describe('safety inspections', () => {
  const inspection = (id, number, failed = []) => ({
    id, failureReasons: { inspectionType: number === 0 ? 'initial' : 'reinspection', inspectionNumber: number, failedKeys: failed },
  })

  test('the newest row of each round counts', () => {
    const rows = [inspection(4, 1), inspection(3, 0), inspection(2, 1), inspection(1, 0)]
    assert.deepEqual(latestInspections(rows).map((row) => row.id), [3, 4])
  })

  test('the oldest rows list only what failed', () => {
    const row = { id: 1, passed: false, failureReasons: ['fireHose', 'other', 'unknown'] }
    assert.equal(inspectionNumber(row), 0)
    assert.deepEqual(failedKeys(row), ['fireHydrantExposed', 'other'])
  })
})

test('venue bookings clash when they share a day', () => {
  const range = (start, end) => ({ start, end })
  assert.equal(rangesOverlap(range('2027-03-01', '2027-03-03'), range('2027-03-03', '2027-03-05')), true)
  assert.equal(rangesOverlap(range('2027-03-01', '2027-03-02'), range('2027-03-03', '2027-03-05')), false)
})

test('applicant passwords are long, mixed and different every time', () => {
  const passwords = Array.from({ length: 200 }, generateApplicantPassword)
  assert.equal(new Set(passwords).size, passwords.length)
  for (const password of passwords) {
    assert.equal(password.length, 16)
    for (const kind of [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z\d]/]) assert.match(password, kind)
    assert.doesNotMatch(password, /[0O1lI]/)
  }
})
