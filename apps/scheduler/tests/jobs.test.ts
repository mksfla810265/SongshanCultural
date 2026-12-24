import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, describe, test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { eq, sql } from 'drizzle-orm'
import { ATTACHMENT_LOCK, getDb, schema, withNamedLock, type ContainerClient } from '@vms/core'
import { backUp, expiredBackups } from '../src/jobs/backup-database.ts'
import { reconcile } from '../src/jobs/delete-stray-blobs.ts'
import { purgeExpiredAttachments } from '../src/jobs/purge-attachments.ts'
import { purgeOldAuditLogs } from '../src/jobs/purge-audit-logs.ts'
import { blobNames, createTestContainer, createTestDatabase, putFile, skip } from './environment.ts'

const at = (time: string) => new Date(`${time.replace(' ', 'T')}+08:00`)

describe('which backups are kept', () => {
  const name = (day: number, hour: number) =>
    `vms/${new Date(Date.UTC(2026, 0, day, hour)).toISOString().slice(0, 13).replaceAll('-', '').replace('T', '_')}0000.sql.gz`

  test('after months of backups: the newest 14, and the last of each of 30 days', () => {
    let stored: string[] = []
    for (let day = 1; day <= 90; day++) {
      for (let hour = 0; hour < 24; hour += 2) {
        stored.push(name(day, hour))
        const expired = new Set(expiredBackups(stored))
        stored = stored.filter((item) => !expired.has(item))
      }
    }
    const newest = [...Array.from({ length: 12 }, (_, i) => name(90, i * 2)), name(89, 20), name(89, 22)]
    const daily = Array.from({ length: 30 }, (_, i) => name(61 + i, 22))
    assert.deepEqual(stored.sort(), [...new Set([...newest, ...daily])].sort())
  })

  test('after a long pause the older daily backups are still there', () => {
    const old = [name(1, 22), name(2, 22), name(3, 22)]
    assert.deepEqual(expiredBackups([...old, ...Array.from({ length: 12 }, (_, i) => name(200, i * 2)), name(201, 0), name(201, 2)]), [])
  })

  test('other files in the container are left alone', () => {
    assert.deepEqual(expiredBackups(Array.from({ length: 50 }, (_, i) => `vms/before-upgrade-${i}.sql.gz`)), [])
  })
})

describe('scheduler jobs', { skip }, () => {
  let dropDatabase: () => Promise<void>
  let container: ContainerClient
  let userId: number

  before(async () => {
    dropDatabase = await createTestDatabase()
    const [{ id }] = await getDb().insert(schema.users).values({ name: '測試', account: 'jobs-test', password: 'x' }).$returningId()
    userId = id
  })
  after(() => dropDatabase())
  beforeEach(async () => { container = await createTestContainer() })
  afterEach(async () => {
    await container.delete()
    for (const table of [schema.applications, schema.venueOpsHandoverGroups, schema.uploadedFiles, schema.auditLogs]) {
      await getDb().delete(table)
    }
  })

  /** An uploaded file; its blob holds something unless `stored` is false. */
  async function file(name: string) {
    const id = `file_${name.padEnd(16, '0')}`
    await getDb().insert(schema.uploadedFiles).values({
      id, filename: `${name}.png`, mimeType: 'image/png', size: 1, path: `uploads/${id}.png`, uploadedBy: userId, uploadedAt: at('2020-01-01 00:00:00'),
    })
    await putFile(container, `uploads/${id}.png`)
    return id
  }
  const stored = async () => (await blobNames(container)).map((name) => name.replace(/^uploads\/file_|0*\.png$/g, ''))
  const record = async (id: string) => (await getDb().select().from(schema.uploadedFiles).where(eq(schema.uploadedFiles.id, id)))[0]

  async function application(status: string, fileIds: string[] = []) {
    const [{ id }] = await getDb().insert(schema.applications).values({ applicantId: userId, status: status as 'closed' }).$returningId()
    await getDb().insert(schema.applicationBasicInfos).values({ applicationId: id, businessAttachmentFileIds: fileIds })
    return id
  }
  async function closedCase(closed: string, fileIds: string[]) {
    const applicationId = await application('closed', fileIds)
    const [{ id }] = await getDb().insert(schema.caseClosures).values({
      applicationId, status: 'completed', statusOverriddenAt: at(closed), updatedAt: at('2020-05-05 05:05:05'),
    }).$returningId()
    return { applicationId, closureId: id }
  }
  const closure = async (id: number) => (await getDb().select().from(schema.caseClosures).where(eq(schema.caseClosures.id, id)))[0]!
  const photos = (applicationId: number, fileIds: string[]) => getDb().insert(schema.venueOpsSafeties)
    .values({ applicationId, passed: true, failureReasons: { photoFileIds: fileIds, signatures: {} } })

  test('a closed case loses its files at the two-year deadline and keeps its records', async () => {
    const id = await file('plan')
    const { closureId } = await closedCase('2024-08-01 09:00:00', [id])

    assert.deepEqual(await purgeExpiredAttachments(at('2026-08-01 08:59:59'), container), { purged: 0, unused: 0, cases: 0 })
    assert.deepEqual(await stored(), ['plan'])

    const now = at('2026-08-01 09:00:00')
    assert.deepEqual(await purgeExpiredAttachments(now, container), { purged: 1, unused: 0, cases: 1 })
    assert.deepEqual(await stored(), [])
    assert.deepEqual((await record(id))?.purgedAt, now)
    const after = await closure(closureId)
    assert.deepEqual(after.attachmentsPurgedAt, now)
    assert.deepEqual(after.updatedAt, at('2020-05-05 05:05:05'))

    assert.deepEqual(await purgeExpiredAttachments(at('2026-08-02 09:00:00'), container), { purged: 0, unused: 0, cases: 0 })
  })

  test('closures from before the status existed count from updated_at; 29 February ends on 28 February', async () => {
    const { closureId } = await closedCase('2024-01-01 00:00:00', [await file('leap')])
    await getDb().update(schema.caseClosures).set({ statusOverriddenAt: null, updatedAt: at('2024-02-29 09:00:00') })
      .where(eq(schema.caseClosures.id, closureId))
    assert.equal((await purgeExpiredAttachments(at('2026-02-28 08:59:59'), container)).purged, 0)
    assert.equal((await purgeExpiredAttachments(at('2026-02-28 09:00:00'), container)).purged, 1)
  })

  test('a reopened case is left alone, and closing it again starts a new period', async () => {
    const { applicationId, closureId } = await closedCase('2024-08-01 09:00:00', [await file('again')])
    const db = getDb()
    await db.update(schema.applications).set({ status: 'approved' }).where(eq(schema.applications.id, applicationId))
    await db.update(schema.caseClosures).set({ status: 'review-manager' }).where(eq(schema.caseClosures.id, closureId))
    assert.equal((await purgeExpiredAttachments(at('2026-09-20 09:00:00'), container)).purged, 0)

    await db.update(schema.applications).set({ status: 'closed' }).where(eq(schema.applications.id, applicationId))
    await db.update(schema.caseClosures).set({
      status: 'completed', statusOverriddenAt: at('2026-09-20 09:00:00'), attachmentsPurgedAt: at('2026-08-01 09:00:00'),
    }).where(eq(schema.caseClosures.id, closureId))
    assert.equal((await purgeExpiredAttachments(at('2028-09-20 08:59:59'), container)).purged, 0)
    assert.deepEqual(await purgeExpiredAttachments(at('2028-09-20 09:00:00'), container), { purged: 1, unused: 0, cases: 1 })
  })

  test('safety photos go with their case, except one an open case uses too', async () => {
    const [initial, shared] = [await file('initial'), await file('shared')]
    const { applicationId } = await closedCase('2024-01-01 00:00:00', [])
    await photos(applicationId, [initial, shared])
    const open = await application('approved')
    await photos(open, [shared])

    assert.deepEqual(await purgeExpiredAttachments(at('2026-12-24 03:15:00'), container), { purged: 1, unused: 0, cases: 1 })
    assert.deepEqual(await stored(), ['shared'])

    // Once the open case is gone too, the file follows although the closed case was already done.
    await getDb().delete(schema.applications).where(eq(schema.applications.id, open))
    assert.deepEqual(await purgeExpiredAttachments(at('2026-12-25 03:15:00'), container), { purged: 1, unused: 0, cases: 0 })
    assert.deepEqual(await stored(), [])
  })

  test('handover photos expire by the creation time of their group', async () => {
    const names = ['old', 'late', 'both', 'incase']
    const [old, late, both, inCase] = await Promise.all(names.map(file)) as [string, string, string, string]
    const group = async (createdAt: string, ...messages: string[][]) => {
      const [{ id }] = await getDb().insert(schema.venueOpsHandoverGroups)
        .values({ title: '交接', handoverDate: '2024-01-01', createdAt: at(createdAt) }).$returningId()
      await getDb().insert(schema.venueOpsHandoverMessages)
        .values(messages.map((photoFileIds) => ({ venueOpsHandoverGroupId: id, message: '內容', photoFileIds, createdAt: at('2026-02-01 00:00:00') })))
    }
    await group('2024-02-29 09:00:00', [old, both, inCase], [late])
    await group('2026-01-01 00:00:00', [both])
    await photos(await application('approved'), [inCase])

    assert.equal((await purgeExpiredAttachments(at('2026-02-28 09:00:00'), container)).purged, 2)
    assert.deepEqual(await stored(), ['both', 'incase'])
    assert.equal((await getDb().select().from(schema.venueOpsHandoverMessages)).length, 3)
  })

  test('an unused file is deleted two years after its last use ended', async () => {
    const [never, removed, used] = [await file('never'), await file('removed'), await file('used')]
    const applicationId = await application('draft', [removed, used])
    const setFiles = (ids: string[]) => getDb().update(schema.applicationBasicInfos).set({ businessAttachmentFileIds: ids })
      .where(eq(schema.applicationBasicInfos.applicationId, applicationId))

    await purgeExpiredAttachments(at('2026-01-01 03:15:00'), container)
    assert.deepEqual((await record(never))?.unreferencedSince, at('2026-01-01 03:15:00'))
    assert.equal((await record(removed))?.unreferencedSince, null)

    await setFiles([used])
    await purgeExpiredAttachments(at('2026-06-01 03:15:00'), container)
    assert.equal((await purgeExpiredAttachments(at('2028-01-01 03:15:00'), container)).unused, 1)
    assert.equal(await record(never), undefined)
    assert.deepEqual(await stored(), ['removed', 'used'])

    // Used again before its time is up: the count starts over.
    await setFiles([used, removed])
    await purgeExpiredAttachments(at('2028-05-01 03:15:00'), container)
    assert.equal((await record(removed))?.unreferencedSince, null)
    await setFiles([used])
    await purgeExpiredAttachments(at('2028-05-02 03:15:00'), container)
    assert.equal((await purgeExpiredAttachments(at('2028-06-02 03:15:00'), container)).unused, 0)
    assert.deepEqual(await stored(), ['removed', 'used'])
  })

  test('more files than one batch are all deleted', async () => {
    const ids = await Promise.all(Array.from({ length: 430 }, (_, i) => file(`n${i}x`)))
    await closedCase('2024-01-01 00:00:00', ids)
    assert.deepEqual(await purgeExpiredAttachments(at('2026-12-24 03:15:00'), container), { purged: 430, unused: 0, cases: 1 })
    assert.deepEqual(await blobNames(container), [])
  })

  test('files whose blob cannot be deleted stay recorded, and the case is not marked as done', async () => {
    const [good, bad] = [await file('good'), await file('bad')]
    const { closureId } = await closedCase('2024-01-01 00:00:00', [good, bad])
    const failing = {
      getBlobClient: (path: string) => (path.includes(bad)
        ? { deleteIfExists: async () => { throw new Error('storage unavailable') } }
        : container.getBlobClient(path)),
    } as unknown as ContainerClient

    const now = at('2026-12-24 03:15:00')
    await assert.rejects(purgeExpiredAttachments(now, failing), /1 of 2 attachment/)
    assert.deepEqual((await record(good))?.purgedAt, now)
    assert.equal((await record(bad))?.purgedAt, null)
    assert.equal((await closure(closureId)).attachmentsPurgedAt, null)

    assert.deepEqual(await purgeExpiredAttachments(now, container), { purged: 1, unused: 0, cases: 1 })
  })

  test('the purge waits while a request is saving attachments', async () => {
    const id = await file('racing')
    await closedCase('2024-01-01 00:00:00', [id])
    let purge!: Promise<unknown>
    await withNamedLock(ATTACHMENT_LOCK, 5, async () => {
      purge = purgeExpiredAttachments(at('2026-12-24 03:15:00'), container)
      await new Promise((resolve) => setTimeout(resolve, 300))
      await application('draft', [id])
    })
    assert.equal((await purge as { purged: number }).purged, 0)
    assert.deepEqual(await stored(), ['racing'])
  })

  test('stray blobs are deleted after a day, and records without a blob are reported', async () => {
    const tomorrow = new Date(Date.now() + 25 * 60 * 60 * 1000)
    await putFile(container, 'uploads/kept.png')
    await putFile(container, 'uploads/stray.png')
    const rows = async () => [
      { path: 'uploads/kept.png', createdAt: at('2026-01-01 00:00:00') },
      { path: 'uploads/gone.png', createdAt: at('2026-01-01 00:00:00') },
      { path: 'uploads/just-uploaded.png', createdAt: tomorrow },
    ]
    assert.deepEqual((await reconcile(container, rows)).deleted, [])
    assert.deepEqual(await reconcile(container, rows, tomorrow), { deleted: ['uploads/stray.png'], missing: ['uploads/gone.png'] })
    assert.deepEqual(await blobNames(container), ['uploads/kept.png'])
  })

  test('nothing is deleted when the database does not belong to the blobs', async () => {
    await Promise.all(Array.from({ length: 21 }, (_, i) => putFile(container, `uploads/${i}.png`)))
    const tomorrow = new Date(Date.now() + 25 * 60 * 60 * 1000)
    await assert.rejects(reconcile(container, async () => [], tomorrow), /21 of 21 blobs/)
    assert.equal((await blobNames(container)).length, 21)
  })

  test('audit log entries go after six months, the closing history of cases never', async () => {
    const now = at('2026-12-13 04:10:00')
    const entry = (action: string, time: string) => ({ action, resource: 'test', eventTime: at(time) })
    await getDb().insert(schema.auditLogs).values([
      entry('post.api/upload', '2026-06-13 04:09:59'),
      entry('login', '2026-06-13 04:10:00'),
      ...['submitted', 'returned', 'completed', 'reopened'].map((step) => entry(`case-closure.${step}`, '2023-01-01 00:00:00')),
    ])
    assert.equal(await purgeOldAuditLogs(now), 1)
    assert.deepEqual((await getDb().select().from(schema.auditLogs)).map((row) => row.action).sort(), [
      'case-closure.completed', 'case-closure.reopened', 'case-closure.returned', 'case-closure.submitted', 'login',
    ])

    await getDb().execute(sql`INSERT INTO audit_logs (action, event_time) SELECT 'get.old', '2020-01-01' FROM seq_1_to_5001`)
    assert.equal(await purgeOldAuditLogs(now), 5001)
  })

  test('a backup is a complete dump, and old ones are deleted', { skip: !process.env.MYSQLDUMP_PATH && 'MYSQLDUMP_PATH not set' }, async () => {
    const database = process.env.DB_DATABASE!
    for (let hour = 10; hour < 25; hour++) await putFile(container, `${database}/20261223_${hour}0000.sql.gz`)
    await putFile(container, 'other_database/20200101_000000.sql.gz')

    const { name, removed } = await backUp(at('2026-12-24 02:00:00'), container)
    assert.equal(name, `${database}/20261224_020000.sql.gz`)
    assert.deepEqual(removed, [`${database}/20261223_110000.sql.gz`, `${database}/20261223_100000.sql.gz`])
    const names = await blobNames(container)
    assert.equal(names.length, 15)
    assert.ok(names.includes('other_database/20200101_000000.sql.gz'))

    const dump = gunzipSync(await container.getBlobClient(name).downloadToBuffer()).toString('utf8')
    assert.match(dump, /CREATE TABLE `uploaded_files`/)
    assert.match(dump, /'測試'/)
    assert.match(dump, /-- Dump completed on [^\n]+\s*$/)
  })

  test('a failed backup leaves no blob and deletes no older one', { skip: !process.env.MYSQLDUMP_PATH && 'MYSQLDUMP_PATH not set' }, async () => {
    const { MYSQLDUMP_PATH, DB_DATABASE } = process.env
    const old = Array.from({ length: 15 }, (_, i) => `missing_database/20261223_${10 + i}0000.sql.gz`)
    for (const name of old) await putFile(container, name)
    try {
      process.env.DB_DATABASE = 'missing_database'
      await assert.rejects(backUp(undefined, container), /exited with 2: .*missing_database/s)
      process.env.MYSQLDUMP_PATH = 'no-such-program'
      await assert.rejects(backUp(undefined, container), /set MYSQLDUMP_PATH/)
    } finally {
      Object.assign(process.env, { MYSQLDUMP_PATH, DB_DATABASE })
    }
    assert.deepEqual(await blobNames(container), old)
  })
})
