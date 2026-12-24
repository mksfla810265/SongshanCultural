import assert from 'node:assert/strict'
import { after, describe, test } from 'node:test'
import { eq, sql } from 'drizzle-orm'
import { closeDb, getDb, type Database } from '../src/db/client.ts'
import { fromTaipeiDateTime, toTaipeiDateTime } from '../src/db/columns.ts'
import {
  activityAnomalies,
  applicationBasicInfos,
  applications,
  electricalPonds,
  uploadedFiles,
  users,
} from '../src/db/schema.ts'

describe('Taipei date-time conversion', () => {
  test('a wall-clock string is read as UTC+8', () => {
    assert.equal(fromTaipeiDateTime('2026-12-24 08:30:00').toISOString(), '2026-12-24T00:30:00.000Z')
  })

  test('a Date is written as Taipei wall-clock time', () => {
    assert.equal(toTaipeiDateTime(new Date('2026-12-24T16:30:00Z')), '2026-12-25 00:30:00')
  })

  test('an invalid Date is refused rather than written as garbage', () => {
    assert.throws(() => toTaipeiDateTime(new Date('nope')), RangeError)
  })
})

// Needs a MariaDB server with the schema applied: set DB_* (see .env.example).
const skip = process.env.DB_DATABASE ? false : 'DB_DATABASE not set'

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

class Rollback extends Error {}

/** Runs the test body in a transaction that is always rolled back. */
async function rolledBack(body: (tx: Transaction) => Promise<void>) {
  try {
    await getDb().transaction(async (tx) => {
      await body(tx)
      throw new Rollback()
    })
  } catch (error) {
    if (!(error instanceof Rollback)) throw error
  }
}

async function rawRow(tx: Transaction, query: ReturnType<typeof sql>) {
  const [rows] = (await tx.execute(query)) as unknown as [Record<string, unknown>[]]
  return rows[0]
}

async function insertUser(tx: Transaction, values: Partial<typeof users.$inferInsert> = {}) {
  const [{ id }] = await tx.insert(users).values({
    name: '測試',
    account: `schema-test-${process.pid}-${Math.random().toString(36).slice(2)}`,
    password: 'x',
    ...values,
  }).$returningId()
  return id
}

describe('schema round trip', { skip }, () => {
  after(() => closeDb())

  test('users: JSON, Taipei timestamp, booleans and defaults', async () => {
    await rolledBack(async (tx) => {
      const lockedUntil = new Date('2026-12-24T00:30:00Z') // 08:30 in Taipei
      const id = await insertUser(tx, { roles: ['admin', 'security'], lockedUntil })

      const [user] = await tx.select().from(users).where(eq(users.id, id))
      assert.deepEqual(user.roles, ['admin', 'security'])
      assert.equal(user.lockedUntil?.toISOString(), lockedUntil.toISOString())
      assert.equal(user.role, 'applicant')
      assert.equal(user.isActive, true)
      assert.equal(user.mustChangePassword, false)
      assert.equal(user.failedLoginAttempts, 0)
      assert.equal(user.createdAt, null)

      // Stored the way Laravel stores it: Taipei wall-clock time, JSON text.
      const raw = await rawRow(tx, sql`SELECT CAST(locked_until AS CHAR) AS locked_until, roles, JSON_VALID(roles) AS valid FROM users WHERE id = ${id}`)
      assert.equal(raw.locked_until, '2026-12-24 08:30:00')
      assert.equal(raw.roles, '["admin","security"]')
      assert.equal(Number(raw.valid), 1)
    })
  })

  test('a row Laravel wrote is read back as the same instant', async () => {
    await rolledBack(async (tx) => {
      const id = await insertUser(tx)
      await tx.execute(sql`UPDATE users SET locked_until = '2026-01-01 00:00:00', roles = '["venue_ops"]' WHERE id = ${id}`)

      const [user] = await tx.select().from(users).where(eq(users.id, id))
      assert.equal(user.lockedUntil?.toISOString(), '2025-12-31T16:00:00.000Z')
      assert.deepEqual(user.roles, ['venue_ops'])
    })
  })

  test('a JSON column holding a bare string or number is parsed exactly once', async () => {
    await rolledBack(async (tx) => {
      const applicantId = await insertUser(tx)
      const [{ id }] = await tx.insert(applications).values({ applicantId }).$returningId()
      await tx.execute(sql`UPDATE applications SET editable_sections = '"all"', editable_blocks = '3' WHERE id = ${id}`)

      const [application] = await tx.select().from(applications).where(eq(applications.id, id))
      assert.equal(application.editableSections, 'all')
      assert.equal(application.editableBlocks, 3)
      assert.equal(application.completionStatus, null)
    })
  })

  test('DATETIME, DATE and nested JSON on application sections', async () => {
    await rolledBack(async (tx) => {
      const applicantId = await insertUser(tx)
      const meeting = new Date('2026-03-01T06:00:00Z') // 14:00 in Taipei
      const [{ id: applicationId }] = await tx.insert(applications)
        .values({ applicantId, coordinationMeetingAt: meeting, completionStatus: { basicInfo: true } })
        .$returningId()
      const contact = { name: '王小明', phones: ['0912345678'], primary: true }
      await tx.insert(applicationBasicInfos).values({
        applicationId,
        activityStartDate: '2026-03-15',
        primaryContact: contact,
      })

      const [application] = await tx.select().from(applications).where(eq(applications.id, applicationId))
      assert.equal(application.status, 'draft')
      assert.equal(application.coordinationMeetingAt?.toISOString(), meeting.toISOString())
      assert.deepEqual(application.completionStatus, { basicInfo: true })

      const [info] = await tx.select().from(applicationBasicInfos).where(eq(applicationBasicInfos.applicationId, applicationId))
      assert.equal(info.activityStartDate, '2026-03-15')
      assert.deepEqual(info.primaryContact, contact)

      const raw = await rawRow(tx, sql`SELECT CAST(coordination_meeting_at AS CHAR) AS at FROM applications WHERE id = ${applicationId}`)
      assert.equal(raw.at, '2026-03-01 14:00:00')
    })
  })

  test('DECIMAL stays a string, as Laravel\'s decimal:2 cast returns it', async () => {
    await rolledBack(async (tx) => {
      const [{ id }] = await tx.insert(electricalPonds).values({ date: '2099-01-01', waterLevel: '12.5' }).$returningId()
      const [pond] = await tx.select().from(electricalPonds).where(eq(electricalPonds.id, id))
      assert.equal(pond.waterLevel, '12.50')
      assert.equal(pond.replenished, false)
    })
  })

  test('TIME, a Chinese default, and CURRENT_TIMESTAMP read in the session time zone', async () => {
    await rolledBack(async (tx) => {
      const applicantId = await insertUser(tx)
      const [{ id: applicationId }] = await tx.insert(applications).values({ applicantId }).$returningId()
      const [{ id }] = await tx.insert(activityAnomalies).values({
        applicationId,
        occurredOn: '2026-03-15',
        occurredTime: '14:05:00',
        location: '一號倉庫',
        description: '測試',
      }).$returningId()
      const [anomaly] = await tx.select().from(activityAnomalies).where(eq(activityAnomalies.id, id))
      assert.equal(anomaly.occurredTime, '14:05:00')
      assert.equal(anomaly.subject, '未命名異常')

      const fileId = `file_test${process.pid}`
      const before = Date.now()
      await tx.insert(uploadedFiles).values({ id: fileId, filename: 'a.png', mimeType: 'image/png', size: 1, path: 'x' })
      const [file] = await tx.select().from(uploadedFiles).where(eq(uploadedFiles.id, fileId))
      // The server fills uploaded_at in +08:00; reading it as Taipei time must give "now".
      assert.ok(Math.abs(file.uploadedAt.getTime() - before) < 60_000, `uploaded_at ${file.uploadedAt.toISOString()} is not now`)
    })
  })

  test('foreign keys are enforced', async () => {
    await rolledBack(async (tx) => {
      await assert.rejects(
        tx.insert(applications).values({ applicantId: 999_999_999 }),
        (error: Error & { cause?: { code?: string } }) =>
          (error.cause?.code ?? (error as { code?: string }).code) === 'ER_NO_REFERENCED_ROW_2',
      )
    })
  })
})
