import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { describe, test } from 'node:test'
import { getContainer } from '../src/blob.ts'

// Needs Blob storage: run `npm run blob:dev` (Azurite) and set
// AZURE_STORAGE_CONNECTION_STRING=UseDevelopmentStorage=true to run.
const skip = process.env.AZURE_STORAGE_CONNECTION_STRING ? false : 'AZURE_STORAGE_CONNECTION_STRING not set'

describe('Blob storage', { skip }, () => {
  test('a private container stores, returns and deletes a file', async () => {
    const container = getContainer('attachments')
    await container.createIfNotExists()

    // Private: no anonymous access level is set on the container.
    const access = await container.getAccessPolicy()
    assert.equal(access.blobPublicAccess, undefined)

    const blob = container.getBlockBlobClient(`tests/${randomUUID()}.txt`)
    const body = Buffer.from('松菸 VMS blob roundtrip')
    await blob.uploadData(body, { blobHTTPHeaders: { blobContentType: 'text/plain' } })

    const properties = await blob.getProperties()
    assert.equal(properties.contentType, 'text/plain')
    assert.equal(properties.contentLength, body.length)
    assert.deepEqual(await blob.downloadToBuffer(), body)

    await blob.delete()
    assert.equal(await blob.exists(), false)
  })
})
