import { defineEventHandler, readMultipartFormData, createError } from 'h3'
import { proxyToBackend } from '../../utils/proxy'

const MAX_FILE_SIZE = 20 * 1024 * 1024 // 20 MB

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
])

export default defineEventHandler(async (event) => {
  const formData = await readMultipartFormData(event)

  if (!formData || formData.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: '未提供檔案',
    })
  }

  // Validate each file part
  for (const part of formData) {
    if (!part.filename) {
      continue // skip non-file fields
    }

    // Validate MIME type
    const mimeType = part.type ?? 'application/octet-stream'
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw createError({
        statusCode: 400,
        statusMessage: `不支援的檔案類型: ${mimeType}`,
      })
    }

    // Validate file size
    if (part.data.length > MAX_FILE_SIZE) {
      throw createError({
        statusCode: 400,
        statusMessage: `檔案大小超過限制 (最大 20MB): ${part.filename}`,
      })
    }
  }

  // Build a FormData to forward to the backend
  const backendForm = new FormData()
  for (const part of formData) {
    if (part.filename) {
      const blob = new Blob([part.data], { type: part.type ?? 'application/octet-stream' })
      backendForm.append(part.name ?? 'file', blob, part.filename)
    } else {
      // Forward non-file fields as-is
      backendForm.append(part.name ?? 'field', part.data.toString('utf-8'))
    }
  }

  return await proxyToBackend(event, '/upload', {
    method: 'POST',
    body: backendForm,
    headers: {
      // Let $fetch set the correct multipart content-type with boundary
    },
  })
})
