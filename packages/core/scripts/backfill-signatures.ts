/**
 * npm run signatures:backfill -w @vms/core             (read-only inventory)
 * npm run signatures:backfill -w @vms/core -- --apply  (move embedded PNGs)
 *
 * Uses packages/core/.env. Counts fields, since some forms have two copies
 * of a signature. Running it again skips already converted fields.
 */
import { eq, gt } from 'drizzle-orm'
import { closeDb, getDb } from '../src/db/client.ts'
import { applications } from '../src/db/schema.ts'
import { signatureFields, signatureTables, signatureTransaction, type SignatureKind } from '../src/signatureFiles.ts'

const args = process.argv.slice(2)
if (args.length > 1 || (args.length && !['--apply', '--dry-run'].includes(args[0]))) {
  console.error('Usage: npm run signatures:backfill -w @vms/core -- [--dry-run | --apply]')
  process.exit(2)
}
const apply = args[0] === '--apply'

function inventory(kind: SignatureKind, row: object) {
  let embedded = 0, references = 0, unexpected = 0
  for (const { target, key } of signatureFields(kind, row)) {
    const value = target[key]
    if (value == null || value === '') continue
    if (typeof value === 'string' && value.startsWith('data:image/png;base64,')) embedded++
    else if (typeof value === 'string' && value.startsWith('sig_form_')) references++
    else unexpected++
  }
  return { embedded, references, unexpected }
}

async function convert(kind: SignatureKind, id: number, applicationId?: number) {
  const table = signatureTables[kind]
  return signatureTransaction(null, async (tx) => {
    // Lock in the same order as case edits and deletions, then use the current
    // values, never the potentially stale JSON from the inventory query.
    if (applicationId !== undefined) {
      await tx.select({ id: applications.id }).from(applications).where(eq(applications.id, applicationId)).for('update')
    }
    const [row] = await tx.select().from(table).where(eq(table.id, id)).for('update')
    if (!row || ('applicationId' in row && row.applicationId !== applicationId)) return 0
    const before = inventory(kind, row)
    if (!before.embedded) return 0
    const changes = await tx.signatureFiles.backfill(kind, row)
    if (!Object.keys(changes).length) return 0
    await tx.update(table).set(changes).where(eq(table.id, id))
    return inventory(kind, row).references - before.references
  })
}

async function scan(kind: SignatureKind) {
  const table = signatureTables[kind]
  const counts = { rows: 0, embedded: 0, references: 0, unexpected: 0, converted: 0, failedRows: 0 }
  let cursor: number | undefined
  for (;;) {
    const rows = await getDb().select().from(table)
      .where(cursor === undefined ? undefined : gt(table.id, cursor)).orderBy(table.id).limit(25)
    if (!rows.length) break
    for (const row of rows) {
      cursor = row.id
      const { embedded, references, unexpected } = inventory(kind, row)
      counts.rows++
      counts.embedded += embedded
      counts.references += references
      counts.unexpected += unexpected
      if (!apply || !embedded) continue
      try {
        counts.converted += await convert(kind, row.id, 'applicationId' in row ? row.applicationId : undefined)
      } catch {
        // Database errors can contain the entire form, including the signature.
        counts.failedRows++
        process.exitCode = 1
      }
    }
  }
  console.log(kind, counts)
}

try {
  console.log(apply ? 'Moving embedded signatures to Blob storage.' : 'Dry run. No changes will be made.')
  for (const kind of Object.keys(signatureTables) as SignatureKind[]) await scan(kind)
} catch {
  console.error('Inventory failed. Check the database settings and schema before retrying.')
  process.exitCode = 1
} finally {
  await closeDb()
}
