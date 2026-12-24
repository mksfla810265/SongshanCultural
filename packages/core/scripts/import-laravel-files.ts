/**
 * One-time move of the former Laravel backend's files into Blob storage.
 *
 *   npm run files:import -w @vms/core -- <Laravel storage/app/public> [--dry-run]
 *
 * For every uploaded file not yet purged, and every signature image:
 *  - already in its container (stored by the API, or by an earlier run): left
 *    alone, so running again is safe;
 *  - on disk: uploaded to the container under its path;
 *  - in neither: an uploaded file gets purged_at, which is how a file whose
 *    bytes are gone is recorded; a signature is only reported.
 *
 * Uses DB_* and AZURE_STORAGE_* from packages/core/.env.
 */
import { existsSync, statSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { eq, isNull } from 'drizzle-orm'
import { CONTAINERS, getContainer, type ContainerName } from '../src/blob.ts'
import { closeDb, getDb } from '../src/db/client.ts'
import { signatures, uploadedFiles } from '../src/db/schema.ts'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const root = args.find((arg) => !arg.startsWith('--'))
if (!root || !existsSync(root)) {
  console.error('Usage: npm run files:import -w @vms/core -- <Laravel storage/app/public> [--dry-run]')
  process.exit(2)
}
const base = resolve(root)
const db = getDb()

/** Uploads what is on disk only; returns the files found in neither place. */
async function importFiles<T extends { id: string; path: string }>(
  title: string, containerName: ContainerName, files: readonly T[], mimeType: (file: T) => string,
): Promise<T[]> {
  const container = getContainer(containerName)
  const missing: T[] = []
  let uploaded = 0
  for (const file of files) {
    // Blob first: files stored by the API exist only there.
    const blob = container.getBlockBlobClient(file.path)
    if (await blob.exists()) continue

    const local = resolve(base, file.path)
    const inside = !relative(base, local).startsWith('..')
    if (!inside || !existsSync(local) || !statSync(local).isFile()) {
      console.log(`  missing ${file.id}  ${file.path} (in neither Blob nor on disk)`)
      missing.push(file)
      continue
    }
    console.log(`  upload  ${file.id}  ${file.path}`)
    if (!dryRun) await blob.uploadFile(local, { blobHTTPHeaders: { blobContentType: mimeType(file) } })
    uploaded++
  }
  console.log(`${title}: ${files.length} in total, ${uploaded} uploaded, ${files.length - uploaded - missing.length} already in Blob, ${missing.length} missing.`)
  return missing
}

try {
  if (dryRun) console.log('Dry run: nothing is changed.')
  const uploads = await db.select().from(uploadedFiles).where(isNull(uploadedFiles.purgedAt))
  const gone = await importFiles('Uploaded files', CONTAINERS.attachments, uploads, (file) => file.mimeType)
  if (!dryRun) {
    for (const file of gone) {
      await db.update(uploadedFiles).set({ purgedAt: new Date() }).where(eq(uploadedFiles.id, file.id))
    }
  }
  await importFiles('Signatures', CONTAINERS.signatures, await db.select().from(signatures), () => 'image/png')
} finally {
  await closeDb()
}
