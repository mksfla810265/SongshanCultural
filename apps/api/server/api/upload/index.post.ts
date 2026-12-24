import { createError, defineEventHandler } from 'h3'
import { eq } from 'drizzle-orm'
import { CONTAINERS, getContainer, getDb, schema, toTaipeiDateTime } from '@vms/core'
import { receiveUpload, UploadError } from '../../utils/receiveUpload'
import { requireSessionUser } from '../../utils/session'
import { filePayload, newFileId, type StoredFile } from '../../utils/storedFile'

/** Blob upload chunking: 4 MiB blocks, up to 4 in flight (at most ~16 MiB buffered). */
const BLOCK_SIZE = 4 * 1024 * 1024
const CONCURRENCY = 4

/**
 * POST /api/upload: one file, streamed into the attachments container, then
 * recorded in uploaded_files (UploadController::store).
 */
export default defineEventHandler(async (event) => {
  const user = requireSessionUser(event)
  const container = getContainer(CONTAINERS.attachments)

  try {
    const file = await receiveUpload<StoredFile>(
      event.node.req,
      async (upload) => {
        const now = new Date()
        const id = newFileId()
        // uploads/YYYY/MM in Taipei time, as the Laravel backend laid them out.
        const month = toTaipeiDateTime(now).slice(0, 7).replace('-', '/')
        const path = `uploads/${month}/${id}.${upload.extension}`
        const blob = container.getBlockBlobClient(path)

        await blob.uploadStream(upload.source, BLOCK_SIZE, CONCURRENCY, {
          blobHTTPHeaders: { blobContentType: upload.mimeType },
        })

        const row: StoredFile = {
          id,
          filename: upload.filename,
          mimeType: upload.mimeType,
          size: upload.size(),
          path,
          uploadedBy: user.id,
          uploadedAt: now,
          createdAt: now,
          updatedAt: now,
          purgedAt: null,
        }
        try {
          await getDb().insert(schema.uploadedFiles).values(row)
        } catch (error) {
          await blob.deleteIfExists().catch(() => {})
          throw error
        }
        return row
      },
      async (row) => {
        await getDb().delete(schema.uploadedFiles).where(eq(schema.uploadedFiles.id, row.id))
        await container.getBlockBlobClient(row.path).deleteIfExists()
      },
    )
    return filePayload(file)
  } catch (error) {
    if (error instanceof UploadError) {
      throw createError({ statusCode: error.status, message: error.message, data: { message: error.message } })
    }
    console.error('[upload] failed:', error)
    throw createError({ statusCode: 502, message: '檔案上傳失敗，請稍後再試' })
  }
})
