import type { H3Event } from 'h3'
import { defineEventHandler, getRequestHeader, readMultipartFormData, createError } from 'h3'
import { proxyToBackend } from '../../utils/proxy'
import { MAX_UPLOAD_REQUEST_SIZE, inspectUploadPart } from '../../utils/uploadValidation'

/**
 * The multipart body is buffered in memory before it can be inspected, so its
 * size has to be capped before (and while) it is read, not afterwards.
 */
function limitRequestBody(event: H3Event, limit: number) {
  const tooLarge = () => createError({
    statusCode: 413,
    message: '上傳內容超過大小限制 (最大 25MB)',
  })

  if (Number(getRequestHeader(event, 'content-length')) > limit) {
    throw tooLarge()
  }

  // A chunked request announces no length, so count the bytes as they arrive
  // and drop the connection once the limit is passed.
  const req = event.node.req
  let received = 0
  req.on('error', () => {})
  req.on('data', (chunk: Buffer) => {
    received += chunk.length
    if (received > limit && !req.destroyed) {
      req.destroy(tooLarge())
    }
  })
}

export default defineEventHandler(async (event) => {
  limitRequestBody(event, MAX_UPLOAD_REQUEST_SIZE)
  const formData = await readMultipartFormData(event)

  if (!formData || !formData.some((part) => part.filename)) {
    throw createError({
      statusCode: 400,
      message: '未提供檔案',
    })
  }

  // Build a FormData to forward to the backend
  const backendForm = new FormData()
  for (const part of formData) {
    if (!part.filename) {
      // Forward non-file fields as-is
      backendForm.append(part.name ?? 'field', part.data.toString('utf-8'))
      continue
    }

    // Validate name, declared type, size and actual content of each file part
    const inspection = inspectUploadPart({
      filename: part.filename,
      type: part.type,
      data: part.data,
    })
    if (!inspection.ok) {
      throw createError({
        statusCode: 400,
        message: inspection.message,
      })
    }

    // Send the type established from the content, not the one the client declared
    const blob = new Blob([part.data as Uint8Array<ArrayBuffer>], { type: inspection.mimeType })
    backendForm.append(part.name ?? 'file', blob, part.filename)
  }

  return await proxyToBackend(event, '/upload', {
    method: 'POST',
    body: backendForm,
  })
})
