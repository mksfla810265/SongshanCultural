import { eq, inArray } from 'drizzle-orm'
import {
  ATTACHMENT_LOCK, attachmentsPurgedAt, closedAt, CONTAINERS, fileIdsByCase, getContainer, getDb, handoverFileIds,
  retentionEnded, schema, withNamedLock, type ContainerClient,
} from '@vms/core'
import type { Job } from '../jobs.ts'

/** Files handled per turn of the lock: saving a form with attachments waits for it, at most 10 seconds. */
const BATCH_SIZE = 200
const PARALLEL_DELETES = 20

const files = schema.uploadedFiles
const closures = schema.caseClosures

/**
 * Deletes uploaded files past their retention period (retention.ts in
 * @vms/core), unless something that is still kept refers to them too:
 *
 * - files of cases closed that long ago, and photos of handover notes that
 *   old: the bytes go and purged_at is set, the record keeps showing the name;
 * - files nothing has referred to for that long: the row goes as well.
 */
export const purgeAttachments: Job = {
  name: 'purge-attachments',
  schedule: '15 3 * * *', // daily 03:15
  async run() {
    const { purged, unused, cases } = await purgeExpiredAttachments()
    console.log(`[purge-attachments] ${purged} file(s) purged from ${cases} closed case(s) and handover notes, ${unused} unused file(s) deleted`)
  },
}

export async function purgeExpiredAttachments(
  now = new Date(),
  container: ContainerClient = getContainer(CONTAINERS.attachments),
) {
  const expiredCases = await casesPastRetention(now)
  const total = { purged: 0, unused: 0, cases: 0 }
  for (;;) {
    const batch = await withNamedLock(ATTACHMENT_LOCK, 60, () => purgeBatch(now, container))
    total.purged += batch.purged
    total.unused += batch.unused
    if (batch.purged + batch.unused < BATCH_SIZE) break
  }

  const finished = expiredCases.filter((closure) => attachmentsPurgedAt(closure) === null).map((closure) => closure.id)
  if (finished.length > 0) {
    await getDb().update(closures).set({ attachmentsPurgedAt: now }).where(inArray(closures.id, finished))
  }
  return { ...total, cases: finished.length }
}

async function casesPastRetention(now: Date) {
  const rows = await getDb().select({
    id: closures.id,
    applicationId: closures.applicationId,
    status: closures.status,
    statusOverriddenAt: closures.statusOverriddenAt,
    updatedAt: closures.updatedAt,
    attachmentsPurgedAt: closures.attachmentsPurgedAt,
  }).from(closures)
    .innerJoin(schema.applications, eq(schema.applications.id, closures.applicationId))
    .where(eq(schema.applications.status, 'closed'))
  return rows.filter((closure) => retentionEnded(closedAt(closure), now))
}

/** The referenced files, by whether anything still within its retention period refers to them. */
async function referencedFiles(now: Date) {
  const db = getDb()
  const expiredCases = new Set((await casesPastRetention(now)).map((closure) => closure.applicationId))
  const kept = new Set<string>()
  const expired = new Set<string>()
  const add = (ids: Iterable<string>, isExpired: boolean) => {
    for (const id of ids) (isExpired ? expired : kept).add(id)
  }
  for (const [applicationId, ids] of await fileIdsByCase(db)) add(ids, expiredCases.has(applicationId))
  for (const { fileIds, createdAt } of await handoverFileIds(db)) add(fileIds, retentionEnded(createdAt, now))
  return { kept, expired }
}

async function purgeBatch(now: Date, container: ContainerClient) {
  const db = getDb()
  const { kept, expired } = await referencedFiles(now)
  const rows = await db.select({
    id: files.id, path: files.path, purgedAt: files.purgedAt, unreferencedSince: files.unreferencedSince,
  }).from(files)

  const isReferenced = (id: string) => kept.has(id) || expired.has(id)
  await setUnreferencedSince(rows.filter((row) => row.unreferencedSince && isReferenced(row.id)), null)
  await setUnreferencedSince(rows.filter((row) => !row.unreferencedSince && !isReferenced(row.id)), now)

  const toDelete = rows.filter((row) => (isReferenced(row.id)
    ? !kept.has(row.id) && row.purgedAt === null
    : retentionEnded(row.unreferencedSince, now))).slice(0, BATCH_SIZE)
  const { deleted, errors } = await deleteBlobs(container, toDelete)

  const purged = deleted.filter((row) => isReferenced(row.id)).map((row) => row.id)
  const unused = deleted.filter((row) => !isReferenced(row.id)).map((row) => row.id)
  if (purged.length > 0) await db.update(files).set({ purgedAt: now }).where(inArray(files.id, purged))
  if (unused.length > 0) await db.delete(files).where(inArray(files.id, unused))

  // What could not be deleted is still recorded as present, so the next run tries again.
  if (errors.length > 0) {
    throw new AggregateError(errors, `${errors.length} of ${toDelete.length} attachment(s) could not be deleted from Blob storage`)
  }
  return { purged: purged.length, unused: unused.length }
}

async function setUnreferencedSince(rows: readonly { id: string }[], value: Date | null) {
  for (let i = 0; i < rows.length; i += 1000) {
    await getDb().update(files).set({ unreferencedSince: value })
      .where(inArray(files.id, rows.slice(i, i + 1000).map((row) => row.id)))
  }
}

async function deleteBlobs<T extends { path: string }>(container: ContainerClient, rows: readonly T[]) {
  const deleted: T[] = []
  const errors: unknown[] = []
  for (let i = 0; i < rows.length; i += PARALLEL_DELETES) {
    await Promise.all(rows.slice(i, i + PARALLEL_DELETES).map(async (row) => {
      try {
        await container.getBlobClient(row.path).deleteIfExists()
        deleted.push(row)
      } catch (error) {
        errors.push(error)
      }
    }))
  }
  return { deleted, errors }
}
