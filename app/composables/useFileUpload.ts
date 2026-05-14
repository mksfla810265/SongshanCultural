export interface FileUploadOptions {
  /** Maximum file size in bytes */
  maxSize?: number
  /** Accepted MIME types (e.g., ['image/png', 'application/pdf']) */
  acceptedTypes?: string[]
  /** Allow multiple files */
  multiple?: boolean
}

export interface UploadedFile {
  file: File
  name: string
  size: number
  type: string
  /** Preview URL (for images) */
  preview?: string
}

export function useFileUpload(options: FileUploadOptions = {}) {
  const {
    maxSize = 10 * 1024 * 1024, // 10MB default
    acceptedTypes = [],
    multiple = false,
  } = options

  const files = ref<UploadedFile[]>([])
  const isUploading = ref(false)
  const progress = ref(0)
  const error = ref<string | null>(null)

  function validateFile(file: File): string | null {
    if (file.size > maxSize) {
      return `檔案 "${file.name}" 超過大小限制 (${Math.round(maxSize / 1024 / 1024)}MB)`
    }
    if (acceptedTypes.length > 0 && !acceptedTypes.includes(file.type)) {
      return `檔案 "${file.name}" 類型不被接受`
    }
    return null
  }

  function selectFiles() {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = multiple
    input.accept = acceptedTypes.join(',')

    input.addEventListener('change', () => {
      const selectedFiles = input.files
      if (!selectedFiles) return

      error.value = null

      for (const file of Array.from(selectedFiles)) {
        const validationError = validateFile(file)
        if (validationError) {
          error.value = validationError
          return
        }

        const uploadedFile: UploadedFile = {
          file,
          name: file.name,
          size: file.size,
          type: file.type,
        }

        // Generate preview for images
        if (file.type.startsWith('image/')) {
          uploadedFile.preview = URL.createObjectURL(file)
        }

        if (multiple) {
          files.value.push(uploadedFile)
        } else {
          // Revoke previous preview URL
          if (files.value[0]?.preview) {
            URL.revokeObjectURL(files.value[0].preview)
          }
          files.value = [uploadedFile]
        }
      }
    })

    input.click()
  }

  function removeFile(index: number) {
    const removed = files.value[index]
    if (removed?.preview) {
      URL.revokeObjectURL(removed.preview)
    }
    files.value.splice(index, 1)
  }

  async function upload(): Promise<string[] | null> {
    if (files.value.length === 0) {
      error.value = '請先選擇檔案'
      return null
    }

    isUploading.value = true
    progress.value = 0
    error.value = null

    try {
      const formData = new FormData()
      for (const uploadedFile of files.value) {
        formData.append('files', uploadedFile.file)
      }

      const response = await $fetch<{ urls: string[] }>('/api/upload', {
        method: 'POST',
        body: formData,
        onResponseError({ response: res }) {
          throw new Error(res._data?.message ?? '上傳失敗')
        },
      })

      progress.value = 100
      return response.urls
    } catch (err) {
      error.value = err instanceof Error ? err.message : '上傳失敗'
      return null
    } finally {
      isUploading.value = false
    }
  }

  // Cleanup preview URLs on scope disposal
  onScopeDispose(() => {
    for (const f of files.value) {
      if (f.preview) URL.revokeObjectURL(f.preview)
    }
  })

  return {
    files,
    isUploading,
    progress,
    error,
    upload,
    removeFile,
    selectFiles,
  }
}
