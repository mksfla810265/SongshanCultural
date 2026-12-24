/**
 * Reads one uploaded file from a multipart request as a stream: the file is
 * checked from its first bytes, then handed to `store` while it is still
 * arriving, so a 25 MB upload never sits in memory.
 *
 * No Nitro or storage imports on purpose: the caller decides where the bytes
 * go, which keeps this testable with an in-memory store.
 */
import type { IncomingHttpHeaders } from 'node:http'
import { PassThrough, type Readable } from 'node:stream'
import busboy from 'busboy'
import { MAX_UPLOAD_FILE_SIZE, MAX_UPLOAD_REQUEST_SIZE, inspectUploadPart } from './uploadValidation.ts'

export class UploadError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'UploadError'
    this.status = status
  }
}

export interface AcceptedUpload {
  /** Name as sent by the browser (already validated). */
  filename: string
  /** Lower-case extension of the filename. */
  extension: string
  /** Type established from the extension and the content. */
  mimeType: string
  /** The file's bytes. Errors (and must not be committed) if the upload fails or is too large. */
  source: Readable
  /** Bytes read so far; the full size once `source` has ended. */
  size(): number
}

/** Form fields that may carry the file (the Laravel backend accepted file or files[]). */
const FILE_FIELDS = new Set(['file', 'files', 'files[]'])

/** Enough for every content check in uploadValidation.ts. */
const HEAD_SIZE = 8192

const tooLarge = (filename: string) => new UploadError(413, `檔案大小超過限制 (最大 25MB): ${filename}`)

/** Reads at least `size` bytes (or the whole stream if shorter), then leaves the stream paused. */
function readHead(stream: Readable, size: number): Promise<{ chunks: Buffer[]; length: number; ended: boolean }> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let length = 0
    const cleanup = () => {
      stream.off('data', onData)
      stream.off('end', onEnd)
      stream.off('error', onError)
    }
    const onData = (chunk: Buffer) => {
      chunks.push(chunk)
      length += chunk.length
      if (length >= size) {
        stream.pause()
        cleanup()
        resolve({ chunks, length, ended: false })
      }
    }
    const onEnd = () => {
      cleanup()
      resolve({ chunks, length, ended: true })
    }
    const onError = (error: Error) => {
      cleanup()
      reject(error)
    }
    stream.on('data', onData)
    stream.on('end', onEnd)
    stream.on('error', onError)
  })
}

async function acceptFile<T>(stream: Readable & { truncated?: boolean }, info: busboy.FileInfo, store: (file: AcceptedUpload) => Promise<T>): Promise<T> {
  const filename = info.filename
  const head = await readHead(stream, HEAD_SIZE)
  const inspection = inspectUploadPart({ filename, type: info.mimeType, data: Buffer.concat(head.chunks) })
  if ('message' in inspection) {
    stream.resume() // drain the rest, or the parser waits for it forever
    throw new UploadError(400, inspection.message)
  }

  // busboy's own stream is never destroyed: the parser would stall waiting
  // for it to be read. On failure the rest is drained and dropped instead.
  const source = new PassThrough()
  // The store sees a failure through its own reading; without this listener a
  // failure before it starts reading would be an uncaught 'error' event.
  source.on('error', () => {})
  let size = head.length
  let failure: Error | undefined
  const fail = (error: Error) => {
    if (failure) return
    failure = error
    source.destroy(error)
    stream.resume()
  }
  const finish = () => {
    if (failure) return
    if (stream.truncated || size > MAX_UPLOAD_FILE_SIZE) fail(tooLarge(filename))
    else source.end()
  }

  for (const chunk of head.chunks) source.write(chunk)
  if (head.ended) {
    finish()
  } else {
    stream.on('data', (chunk: Buffer) => {
      if (failure) return
      size += chunk.length
      if (size > MAX_UPLOAD_FILE_SIZE) return fail(tooLarge(filename))
      if (!source.write(chunk)) {
        stream.pause()
        source.once('drain', () => { if (!failure) stream.resume() })
      }
    })
    stream.on('limit', () => fail(tooLarge(filename)))
    stream.on('end', finish)
    stream.on('error', (error: Error) => fail(error))
    stream.resume()
  }

  try {
    return await store({
      filename,
      extension: filename.split('.').pop()!.toLowerCase(),
      mimeType: inspection.mimeType,
      source,
      size: () => size,
    })
  } catch (error) {
    fail(error as Error)
    throw failure instanceof UploadError ? failure : error
  }
}

/**
 * Parses the request and passes its single file to `store`. Resolves with what
 * `store` returned once the whole request has been read. Rejects with an
 * UploadError for anything the sender got wrong; if a second file turns up
 * after the first was stored, `discard` undoes the first.
 */
export function receiveUpload<T>(
  req: Readable & { headers: IncomingHttpHeaders },
  store: (file: AcceptedUpload) => Promise<T>,
  discard: (stored: T) => Promise<void>,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (Number(req.headers['content-length']) > MAX_UPLOAD_REQUEST_SIZE) {
      reject(new UploadError(413, '上傳內容超過大小限制 (最大 25MB)'))
      return
    }

    let parser: busboy.Busboy
    try {
      parser = busboy({
        headers: req.headers,
        // Browsers send UTF-8 file names; busboy would read them as Latin-1.
        defParamCharset: 'utf8',
        limits: { files: 1, fileSize: MAX_UPLOAD_FILE_SIZE + 1, fields: 20, fieldSize: 64 * 1024, parts: 30 },
      })
    } catch {
      reject(new UploadError(400, '未提供檔案'))
      return
    }

    let task: Promise<T> | undefined
    let extraFile = false

    parser.on('file', (name, stream, info) => {
      if (task || !FILE_FIELDS.has(name) || !info.filename) {
        stream.resume()
        return
      }
      task = acceptFile(stream, info, store)
      task.catch(() => {}) // settled in 'close'
    })
    parser.on('filesLimit', () => { extraFile = true })
    parser.on('error', () => {
      req.unpipe(parser)
      req.resume()
      reject(new UploadError(400, '上傳內容格式錯誤'))
    })
    parser.on('close', async () => {
      if (!task) {
        reject(new UploadError(400, '未提供檔案'))
        return
      }
      try {
        const stored = await task
        if (extraFile) {
          await discard(stored).catch(() => {})
          reject(new UploadError(400, '一次只能上傳一個檔案'))
          return
        }
        resolve(stored)
      } catch (error) {
        reject(error)
      }
    })

    // A chunked request announces no length: count it as it arrives.
    let received = 0
    req.on('data', (chunk: Buffer) => {
      received += chunk.length
      if (received > MAX_UPLOAD_REQUEST_SIZE) {
        req.unpipe(parser)
        req.destroy()
        reject(new UploadError(413, '上傳內容超過大小限制 (最大 25MB)'))
      }
    })
    req.pipe(parser)
  })
}
