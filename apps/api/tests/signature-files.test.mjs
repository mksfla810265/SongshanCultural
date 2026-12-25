import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { MySqlDialect } from 'drizzle-orm/mysql-core'
import { closeDb, getBlobService, getDb, InvalidSignatureError, loadSignatureImages, schema, signatureTransaction } from '@vms/core'
import { signatureTimesFor } from '../server/services/signatureTimes.ts'

// Neither client should reach a server, even if a developer has DB_* or AZURE_* set.
Object.assign(process.env, {
  DB_HOST: 'db.invalid', DB_DATABASE: 'unit', DB_USERNAME: 'unit', DB_PASSWORD: '',
  AZURE_STORAGE_CONNECTION_STRING: 'DefaultEndpointsProtocol=https;AccountName=unit;AccountKey=QUFBQQ==;BlobEndpoint=https://blob.invalid',
})
after(closeDb)

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGPg4uL6DwABXgEe7ObnCAAAAABJRU5ErkJggg=='
const OTHER = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMICAj4DwAD1AHw410Q2gAAAABJRU5ErkJggg=='

function inspection() {
  return {
    id: 3,
    applicationId: 42,
    applicantSignature: PNG,
    failureReasons: {
      signatures: { applicant: PNG, venueOps: OTHER },
      signatureSavedAt: { applicant: '2026-09-01T12:30:00+08:00', venueOps: '2026-09-01T12:31:00+08:00' },
      photoFileIds: ['file_123'],
    },
  }
}

/** Transaction changes are staged, but Blob writes are immediate just like in production. */
function mockStorage(t) {
  const blobs = new Map()
  const uploads = []
  const rows = new Map()
  const dialect = new MySqlDialect()
  const client = (path) => ({
    async uploadData(bytes) {
      uploads.push(path)
      blobs.set(path, Buffer.from(bytes))
    },
    async downloadToBuffer() {
      if (!blobs.has(path)) throw Object.assign(new Error('Blob missing'), { statusCode: 404 })
      return blobs.get(path)
    },
    async deleteIfExists() { return { succeeded: blobs.delete(path) } },
  })
  t.mock.method(getBlobService(), 'getContainerClient', (name) => {
    assert.equal(name, 'signatures')
    return { getBlockBlobClient: client, getBlobClient: client }
  })
  t.mock.method(getDb(), 'transaction', async (task) => {
    const staged = new Map(rows)
    const matching = (where) => {
      const { params } = dialect.sqlToQuery(where)
      return [...staged.values()].filter((row) => params.includes(row.id))
    }
    const tx = {
      insert(table) {
        assert.equal(table, schema.signatures)
        return {
          values(row) {
            assert.ok(!staged.has(row.id))
            staged.set(row.id, row)
          },
        }
      },
      select() {
        return {
          from(table) {
            assert.equal(table, schema.signatures)
            return { where: matching }
          },
        }
      },
      delete(table) {
        assert.equal(table, schema.signatures)
        return {
          where(condition) {
            for (const row of matching(condition)) staged.delete(row.id)
          },
        }
      },
    }
    const result = await task(tx)
    rows.clear()
    for (const [id, row] of staged) rows.set(id, row)
    return result
  })
  return { rows, blobs, uploads }
}

async function saveInspection(row = inspection(), previous) {
  await signatureTransaction(7, (tx) => tx.signatureFiles.save('safety', row.applicationId, row, previous))
  return row
}

test('safety stores two PNGs, shares the applicant reference, and restores both images', async (t) => {
  const { rows, blobs, uploads } = mockStorage(t)
  const row = await saveInspection()
  assert.equal(uploads.length, 2)
  assert.equal(rows.size, 2)
  assert.equal(row.applicantSignature, row.failureReasons.signatures.applicant)
  assert.notEqual(row.applicantSignature, row.failureReasons.signatures.venueOps)
  for (const id of Object.values(row.failureReasons.signatures)) {
    assert.match(id, /^sig_form_/)
    const metadata = rows.get(id)
    assert.equal(metadata.applicationId, row.applicationId)
    assert.equal(metadata.signedBy, 7)
    assert.ok(blobs.has(metadata.path))
  }
  const restored = structuredClone(row)
  await signatureTransaction(7, (tx) => loadSignatureImages(tx, 'safety', [restored]))
  assert.deepEqual(restored, inspection())
  const times = await signatureTimesFor({}, restored.failureReasons.signatures, row.failureReasons)
  assert.deepEqual(times, row.failureReasons.signatureSavedAt)
  const resaved = await saveInspection(restored, row)
  assert.deepEqual(resaved, row)
  assert.equal(uploads.length, 2)
})

test('rollback removes only the new upload, then a successful replacement retires only the old one', async (t) => {
  const { rows, blobs } = mockStorage(t)
  const original = await saveInspection()
  const applicantPath = rows.get(original.applicantSignature).path
  const venuePath = rows.get(original.failureReasons.signatures.venueOps).path
  const changed = () => {
    const row = inspection()
    row.applicantSignature = row.failureReasons.signatures.applicant = OTHER
    return row
  }
  await assert.rejects(signatureTransaction(7, async (tx) => {
    await tx.signatureFiles.save('safety', original.applicationId, changed(), original)
    assert.equal(blobs.size, 3)
    throw new Error('form write failed')
  }), /form write failed/)
  assert.ok(rows.has(original.applicantSignature))
  assert.deepEqual(new Set(blobs.keys()), new Set([applicantPath, venuePath]))

  const replaced = await saveInspection(changed(), original)
  assert.equal(rows.size, 2)
  assert.equal(blobs.size, 2)
  assert.ok(!rows.has(original.applicantSignature))
  assert.ok(!blobs.has(applicantPath))
  assert.ok(blobs.has(venuePath))
  assert.ok(blobs.has(rows.get(replaced.applicantSignature).path))
  await signatureTransaction(7, (tx) => tx.signatureFiles.remove('safety', replaced))
  assert.equal(rows.size, 0)
  assert.equal(blobs.size, 0)
})

test('a signature cannot be used by another application or a different signer', async (t) => {
  const { rows, blobs } = mockStorage(t)
  const original = await saveInspection()
  const foreign = { ...original, applicationId: 99 }
  await assert.rejects(saveInspection(inspection(), foreign), /ownership/)
  await assert.rejects(signatureTransaction(7, (tx) => loadSignatureImages(tx, 'safety', [foreign])), /ownership/)
  await assert.rejects(signatureTransaction(7, (tx) => tx.signatureFiles.remove('safety', foreign)), /ownership/)
  const wrongSigner = { applicationId: original.applicationId, applicantSignature: original.failureReasons.signatures.venueOps }
  await assert.rejects(signatureTransaction(7, (tx) => loadSignatureImages(tx, 'safety', [wrongSigner])), /ownership/)
  assert.equal(rows.size, 2)
  assert.equal(blobs.size, 2)
})

test('rejects client-supplied references and invalid PNGs without leaving a partial upload', async (t) => {
  const { blobs, rows } = mockStorage(t)
  for (const value of ['sig_form_untrusted', 'data:image/png;base64,ZmFrZQ==', PNG + '!']) {
    const row = inspection()
    row.failureReasons.signatures.venueOps = value
    await assert.rejects(saveInspection(row), InvalidSignatureError)
    assert.equal(rows.size, 0)
    assert.equal(blobs.size, 0)
  }
})

test('legacy inspections remain readable, migrate once and preserve timestamps and unrelated fields', async (t) => {
  const { uploads, rows } = mockStorage(t)
  const original = { ...inspection(), createdAt: new Date('2026-09-01T12:32:00+08:00') }
  const row = structuredClone(original)
  await signatureTransaction(null, async (tx) => {
    await loadSignatureImages(tx, 'safety', [row])
    assert.deepEqual(row, original)
    const changes = await tx.signatureFiles.backfill('safety', row)
    assert.deepEqual(Object.keys(changes).sort(), ['applicantSignature', 'failureReasons'])
    assert.equal(changes.applicantSignature, changes.failureReasons.signatures.applicant)
    assert.deepEqual(await tx.signatureFiles.backfill('safety', row), {})
  })
  assert.equal(uploads.length, 2)
  for (const metadata of rows.values()) {
    assert.equal(metadata.signedBy, null)
    assert.deepEqual(metadata.createdAt, original.createdAt)
  }
  await signatureTransaction(null, (tx) => loadSignatureImages(tx, 'safety', [row]))
  assert.deepEqual(row, original)
})

test('a partial door signature update retains the other signatures until reset', async (t) => {
  const { rows, blobs } = mockStorage(t)
  const entry = { applicationId: 42, applicantSignature: PNG, notEnteredApplicantSignature: OTHER }
  await signatureTransaction(7, (tx) => tx.signatureFiles.save('door', 42, entry))
  const changes = { venueAcceptanceSignature: OTHER }
  await signatureTransaction(7, (tx) => tx.signatureFiles.save('door', 42, changes, entry))
  assert.equal(rows.size, 3)
  assert.equal(blobs.size, 3)
  const reset = { applicantSignature: null, venueAcceptanceSignature: null, notEnteredApplicantSignature: null }
  await signatureTransaction(7, (tx) => tx.signatureFiles.save('door', 42, reset, { ...entry, ...changes }))
  assert.equal(rows.size, 0)
  assert.equal(blobs.size, 0)
})

test('a bad or missing PNG cannot be returned as a completed signature', async (t) => {
  const { blobs, rows } = mockStorage(t)
  const row = await saveInspection()
  const path = rows.get(row.applicantSignature).path
  const read = () => signatureTransaction(7, (tx) => loadSignatureImages(tx, 'safety', [structuredClone(row)]))
  blobs.set(path, Buffer.from('changed'))
  await assert.rejects(read(), /content mismatch/)
  blobs.delete(path)
  await assert.rejects(read(), /Blob missing/)
  rows.delete(row.applicantSignature)
  await assert.rejects(read(), /Missing signature metadata/)
})

test('the remaining forms round-trip each signature slot, including both door states and security without a case', async (t) => {
  const { rows } = mockStorage(t)
  const signatures = { applicant: PNG, venueOps: OTHER }
  const examples = [
    ['handover', { equipmentHandoverSheet: { signatures }, applicantSignature: PNG, venueOpsSignature: OTHER }, 2],
    ['equipment', { equipmentBorrowSheet: { signatures }, applicantSignature: PNG }, 2],
    ['power', { electricianSignature: PNG, facilitySignature: OTHER, applicantSignature: PNG, managementSignature: OTHER }, 4],
    ['door', {
      applicantSignature: PNG, venueAcceptanceSignature: OTHER,
      notEnteredApplicantSignature: PNG, notEnteredVenueAcceptanceSignature: OTHER,
    }, 4],
    ['violation', { signatures: { reinspectionPerson: PNG, representative: OTHER } }, 2],
    ['closure', { applicantSignature: PNG }, 1],
    ['security', { applicantSignature: PNG }, 1],
  ]
  for (const [kind, fields, count] of examples) {
    const original = kind === 'security' ? fields : { ...fields, applicationId: 42 }
    const row = structuredClone(original)
    const before = rows.size
    await signatureTransaction(7, (tx) => tx.signatureFiles.save(kind, row.applicationId ?? null, row))
    assert.equal(rows.size - before, count, kind)
    assert.doesNotMatch(JSON.stringify(row), /data:image/, kind)
    await signatureTransaction(7, (tx) => loadSignatureImages(tx, kind, [row]))
    assert.deepEqual(row, original, kind)
  }
})
