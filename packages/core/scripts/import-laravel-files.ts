/**
 * One-time move of the Laravel backend's uploaded files into Blob storage.
 *
 *   npm run files:import -w @vms/core -- <Laravel storage/app/public> [--dry-run]
 *
 * For every uploaded_files row not yet purged:
 *  - already in the attachments container (uploaded through the API, or by an
 *    earlier run): left alone, so running again is safe;
 *  - on disk: uploaded to the container under its path;
 *  - in neither: purged_at is set. The Laravel backend treated a file missing
 *    on disk as purged; purged_at now records that.
 *
 * Uses DB_* and AZURE_STORAGE_* from packages/core/.env.
 */
import { existsSync, statSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { eq, isNull } from 'drizzle-orm'
import { CONTAINERS, getContainer } from '../src/blob.ts'
import { closeDb, getDb } from '../src/db/client.ts'
import { uploadedFiles } from '../src/db/schema.ts'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const root = args.find((arg) => !arg.startsWith('--'))
if (!root || !existsSync(root)) {
  console.error('Usage: npm run files:import -w @vms/core -- <Laravel storage/app/public> [--dry-run]')
  process.exit(2)
}
const base = resolve(root)

const counts = { uploaded: 0, alreadyInBlob: 0, markedPurged: 0 }
const container = getContainer(CONTAINERS.attachments)
const db = getDb()

try {
  const rows = await db.select().from(uploadedFiles).where(isNull(uploadedFiles.purgedAt))
  console.log(`${rows.length} file(s) not purged${dryRun ? ' (dry run: nothing is changed)' : ''}`)

  for (const file of rows) {
    // Blob first: files uploaded through the API exist only there.
    const blob = container.getBlockBlobClient(file.path)
    if (await blob.exists()) {
      counts.alreadyInBlob++
      continue
    }

    const local = resolve(base, file.path)
    const inside = !relative(base, local).startsWith('..')
    const onDisk = inside && existsSync(local) && statSync(local).isFile()

    if (!onDisk) {
      console.log(`  purged  ${file.id}  ${file.path} (in neither Blob nor on disk)`)
      if (!dryRun) {
        await db.update(uploadedFiles).set({ purgedAt: new Date() }).where(eq(uploadedFiles.id, file.id))
      }
      counts.markedPurged++
      continue
    }

    console.log(`  upload  ${file.id}  ${file.path}`)
    if (!dryRun) {
      await blob.uploadFile(local, { blobHTTPHeaders: { blobContentType: file.mimeType } })
    }
    counts.uploaded++
  }

  console.log(`Uploaded ${counts.uploaded}, already in Blob ${counts.alreadyInBlob}, marked purged ${counts.markedPurged}.`)
} finally {
  await closeDb()
}
