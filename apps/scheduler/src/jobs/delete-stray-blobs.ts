import { isNull } from 'drizzle-orm'
import { CONTAINERS, getContainer, getDb, schema, type ContainerClient } from '@vms/core'
import type { Job } from '../jobs.ts'

/** An upload writes the blob first and its row afterwards: leave recent ones alone. */
const MIN_AGE_MS = 24 * 60 * 60 * 1000

/** More strays than this, and than a tenth of all blobs, means something else is wrong. */
const MAX_STRAYS = 20

interface StoredRow { path: string; createdAt: Date | null }

/**
 * Compares Blob storage with the database. Blobs without a row (an upload cut
 * off half-way, a deletion that failed) are deleted; rows whose blob is gone
 * are only reported, since something other than this system removed it.
 */
export const deleteStrayBlobs: Job = {
  name: 'delete-stray-blobs',
  schedule: '45 3 * * *', // daily 03:45
  async run() {
    const { uploadedFiles, signatures } = schema
    await reconcile(getContainer(CONTAINERS.attachments), () => getDb()
      .select({ path: uploadedFiles.path, createdAt: uploadedFiles.uploadedAt })
      .from(uploadedFiles).where(isNull(uploadedFiles.purgedAt)))
    await reconcile(getContainer(CONTAINERS.signatures), () => getDb()
      .select({ path: signatures.path, createdAt: signatures.createdAt }).from(signatures))
  },
}

export async function reconcile(container: ContainerClient, readRows: () => Promise<StoredRow[]>, now = new Date()) {
  const cutoff = new Date(now.getTime() - MIN_AGE_MS)
  // Blobs before rows: a row that appears in between only adds to what is kept.
  const blobs = new Map<string, Date>()
  for await (const blob of container.listBlobsFlat()) blobs.set(blob.name, blob.properties.lastModified)
  const rows = await readRows()
  const recorded = new Set(rows.map((row) => row.path))

  const missing = rows.filter((row) => !blobs.has(row.path) && (!row.createdAt || row.createdAt < cutoff))
  if (missing.length > 0) {
    console.warn(`[delete-stray-blobs] ${container.containerName}: ${missing.length} record(s) without a blob, e.g. ${missing.slice(0, 5).map((row) => row.path).join(', ')}`)
  }

  const strays = [...blobs].filter(([name, modified]) => !recorded.has(name) && modified < cutoff).map(([name]) => name)
  if (strays.length > MAX_STRAYS && strays.length > blobs.size / 10) {
    throw new Error(`${container.containerName}: ${strays.length} of ${blobs.size} blobs have no record in the database. Nothing was deleted; check that DB_* and AZURE_STORAGE_* belong together, or whether an old backup was restored.`)
  }
  for (const name of strays) await container.getBlobClient(name).deleteIfExists()
  console.log(`[delete-stray-blobs] ${container.containerName}: ${blobs.size} blob(s), ${strays.length} without a record deleted`)
  return { deleted: strays, missing: missing.map((row) => row.path) }
}
