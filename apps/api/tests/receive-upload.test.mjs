import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { describe, test } from 'node:test'
import { receiveUpload, UploadError } from '../server/utils/receiveUpload.ts'
import { MAX_UPLOAD_FILE_SIZE } from '../server/utils/uploadValidation.ts'

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20_000, 7)])
const BOUNDARY = '----vmsTestBoundary'

/** A multipart request, sent in small chunks like a real socket would. */
function request(parts, { chunkSize = 16 * 1024, headers = {} } = {}) {
  const pieces = []
  for (const part of parts) {
    const disposition = part.filename === undefined
      ? `form-data; name="${part.name}"`
      : `form-data; name="${part.name}"; filename="${part.filename}"`
    pieces.push(Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: ${disposition}\r\n`
      + (part.type ? `Content-Type: ${part.type}\r\n` : '') + '\r\n'))
    pieces.push(Buffer.isBuffer(part.data) ? part.data : Buffer.from(part.data))
    pieces.push(Buffer.from('\r\n'))
  }
  pieces.push(Buffer.from(`--${BOUNDARY}--\r\n`))
  const body = Buffer.concat(pieces)

  const req = Readable.from((function* () {
    for (let i = 0; i < body.length; i += chunkSize) yield body.subarray(i, i + chunkSize)
  })(), { objectMode: false })
  req.headers = { 'content-type': `multipart/form-data; boundary=${BOUNDARY}`, ...headers }
  return req
}

/** Stores into memory, like the Blob upload: reads the whole source or fails with it. */
function memoryStore() {
  const stored = []
  const discarded = []
  return {
    stored,
    discarded,
    store: async (file) => {
      const chunks = []
      for await (const chunk of file.source) chunks.push(chunk)
      const record = { ...file, data: Buffer.concat(chunks), size: file.size() }
      delete record.source
      stored.push(record)
      return record
    },
    discard: async (record) => { discarded.push(record) },
  }
}

async function rejectsWith(promise, status, pattern) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof UploadError, `expected UploadError, got ${error}`)
    assert.equal(error.status, status)
    if (pattern) assert.match(error.message, pattern)
    return true
  })
}

describe('receiveUpload', () => {
  test('streams a valid file to the store byte for byte', async () => {
    const memory = memoryStore()
    const result = await receiveUpload(
      request([{ name: 'context', data: 'safety' }, { name: 'file', filename: 'photo.png', type: 'image/png', data: PNG }]),
      memory.store, memory.discard,
    )
    assert.equal(result.filename, 'photo.png')
    assert.equal(result.extension, 'png')
    assert.equal(result.mimeType, 'image/png')
    assert.equal(result.size, PNG.length)
    assert.ok(result.data.equals(PNG))
  })

  test('keeps UTF-8 file names intact', async () => {
    const memory = memoryStore()
    const result = await receiveUpload(
      request([{ name: 'file', filename: '場地平面圖.PNG', type: 'image/png', data: PNG }]),
      memory.store, memory.discard,
    )
    assert.equal(result.filename, '場地平面圖.PNG')
    assert.equal(result.extension, 'png')
  })

  test('records the type found in the content, not the declared one', async () => {
    const memory = memoryStore()
    const result = await receiveUpload(
      request([{ name: 'file', filename: 'photo.jpg', type: 'image/jpeg', data: PNG }]),
      memory.store, memory.discard,
    )
    assert.equal(result.mimeType, 'image/png')
  })

  test('accepts the files field the Laravel backend accepted', async () => {
    const memory = memoryStore()
    await receiveUpload(request([{ name: 'files[]', filename: 'a.png', type: 'image/png', data: PNG }]), memory.store, memory.discard)
    assert.equal(memory.stored.length, 1)
  })

  test('refuses content that does not match the extension, without storing', async () => {
    const memory = memoryStore()
    await rejectsWith(
      receiveUpload(request([{ name: 'file', filename: 'fake.pdf', type: 'application/pdf', data: PNG }]), memory.store, memory.discard),
      400, /檔案內容與副檔名不符/,
    )
    assert.equal(memory.stored.length, 0)
  })

  test('refuses a request without a file', async () => {
    const memory = memoryStore()
    await rejectsWith(receiveUpload(request([{ name: 'context', data: 'x' }]), memory.store, memory.discard), 400, /未提供檔案/)
    await rejectsWith(receiveUpload(request([{ name: 'file', filename: '', type: 'image/png', data: '' }]), memory.store, memory.discard), 400, /未提供檔案/)
  })

  test('a file over 25 MB fails inside the store, so nothing is committed', async () => {
    const memory = memoryStore()
    const big = Buffer.concat([PNG, Buffer.alloc(MAX_UPLOAD_FILE_SIZE - PNG.length + 1)])
    await rejectsWith(
      receiveUpload(request([{ name: 'file', filename: 'big.png', type: 'image/png', data: big }], { chunkSize: 256 * 1024 }), memory.store, memory.discard),
      413, /25MB/,
    )
    assert.equal(memory.stored.length, 0)
  })

  test('a file of exactly 25 MB is accepted', async () => {
    const memory = memoryStore()
    const exact = Buffer.concat([PNG, Buffer.alloc(MAX_UPLOAD_FILE_SIZE - PNG.length)])
    const result = await receiveUpload(
      request([{ name: 'file', filename: 'exact.png', type: 'image/png', data: exact }], { chunkSize: 256 * 1024 }),
      memory.store, memory.discard,
    )
    assert.equal(result.size, MAX_UPLOAD_FILE_SIZE)
  })

  test('an announced length over the limit is refused before reading', async () => {
    const memory = memoryStore()
    await rejectsWith(
      receiveUpload(request([{ name: 'file', filename: 'a.png', type: 'image/png', data: PNG }], { headers: { 'content-length': String(30 * 1024 * 1024) } }), memory.store, memory.discard),
      413,
    )
  })

  test('a second file undoes the first', async () => {
    const memory = memoryStore()
    await rejectsWith(
      receiveUpload(request([
        { name: 'file', filename: 'a.png', type: 'image/png', data: PNG },
        { name: 'file', filename: 'b.png', type: 'image/png', data: PNG },
      ]), memory.store, memory.discard),
      400, /一次只能上傳一個檔案/,
    )
    assert.equal(memory.discarded.length, 1)
    assert.equal(memory.discarded[0].filename, 'a.png')
  })

  test('a store failure is reported and the request is still read to the end', async () => {
    const failing = async (file) => {
      throw new Error('blob unavailable') // without reading the source
    }
    await assert.rejects(
      receiveUpload(request([{ name: 'file', filename: 'a.png', type: 'image/png', data: Buffer.concat([PNG, Buffer.alloc(2_000_000)]) }]), failing, async () => {}),
      /blob unavailable/,
    )
  })

  test('a body that is not multipart is refused', async () => {
    const req = Readable.from([Buffer.from('{}')])
    req.headers = { 'content-type': 'application/json' }
    await rejectsWith(receiveUpload(req, async () => {}, async () => {}), 400)
  })
})
