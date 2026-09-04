<script setup lang="ts">
export interface FileInfo {
  id?: string
  fileId?: string
  name: string
  size: number
  mimeType?: string
  url?: string
  downloadUrl?: string
  progress?: number
  error?: string
  missing?: boolean
}

const props = withDefaults(
  defineProps<{
    accept?: string
    maxSize?: number
    multiple?: boolean
    /** Either FileInfo[] (multi) or fileId string (single) */
    modelValue?: FileInfo[] | string | null
    label?: string
    applicationId?: string
  }>(),
  {
    accept: '*',
    maxSize: 25 * 1024 * 1024,
    multiple: false,
    modelValue: null,
    label: '',
  },
)

const emit = defineEmits<{
  'update:modelValue': [files: FileInfo[] | string | null]
  preview: [file: FileInfo]
  download: [file: FileInfo]
}>()

// Internal list — always an array regardless of v-model shape
const files = ref<FileInfo[]>([])
const hydratedFileIds = new Set<string>()

async function hydrateFileInfo(fileId: string) {
  if (hydratedFileIds.has(fileId)) return
  hydratedFileIds.add(fileId)

  try {
    const metadata = await $fetch<FileInfo & { filename?: string }>(`/api/files/${fileId}`)
    const index = files.value.findIndex(file => file.id === fileId)
    if (index === -1) return

    files.value[index] = {
      ...files.value[index],
      ...metadata,
      id: metadata.id ?? metadata.fileId ?? fileId,
      name: metadata.name ?? metadata.filename ?? files.value[index].name,
    }
    files.value = [...files.value]
  } catch {
    hydratedFileIds.delete(fileId)
  }
}

// Initialize from modelValue
function syncFromModel() {
  if (Array.isArray(props.modelValue)) {
    files.value = [...props.modelValue]
  } else if (typeof props.modelValue === 'string' && props.modelValue) {
    // Single file id string — show as one file
    if (files.value.length === 0 || files.value[0].id !== props.modelValue) {
      files.value = [{ id: props.modelValue, name: '已上傳檔案', size: 0 }]
    }
    hydrateFileInfo(props.modelValue)
  } else {
    files.value = []
  }
}
syncFromModel()
watch(() => props.modelValue, syncFromModel)

function emitChange() {
  if (props.multiple) {
    emit('update:modelValue', files.value)
  } else {
    // Single mode: emit just the fileId string (or empty string)
    const first = files.value[0]
    emit('update:modelValue', first?.id ?? '')
  }
}

const isDragging = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const uploadError = ref('')

function formatSize(bytes: number): string {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function isPdfFile(file: FileInfo) {
  return file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

function canPreviewPdf(file: FileInfo) {
  return !file.missing && isPdfFile(file) && Boolean(file.id || file.url) && !file.error && file.progress !== 0
}

function canDownloadFile(file: FileInfo) {
  return !file.missing && Boolean(file.id || file.url || file.downloadUrl) && !file.error && file.progress !== 0
}

function previewFile(file: FileInfo) {
  if (!canPreviewPdf(file)) return
  emit('preview', file)
}

function downloadFile(file: FileInfo) {
  if (!canDownloadFile(file)) return
  emit('download', file)
}

function triggerInput() {
  fileInput.value?.click()
}

function onDragOver(e: DragEvent) {
  e.preventDefault()
  isDragging.value = true
}

function onDragLeave() {
  isDragging.value = false
}

function onDrop(e: DragEvent) {
  e.preventDefault()
  isDragging.value = false
  const fl = e.dataTransfer?.files
  if (fl) handleFiles(fl)
}

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files) handleFiles(input.files)
  input.value = ''
}

function handleFiles(fileList: FileList) {
  uploadError.value = ''
  const acceptExts = props.accept
    .split(',')
    .map((ext) => ext.trim().toLowerCase())

  for (const file of Array.from(fileList)) {
    if (props.accept !== '*') {
      const ext = '.' + file.name.split('.').pop()?.toLowerCase()
      if (!acceptExts.includes(ext)) {
        uploadError.value = `不支援的檔案格式: ${file.name}`
        continue
      }
    }
    if (file.size > props.maxSize) {
      uploadError.value = `檔案過大: ${file.name} (上限 ${formatSize(props.maxSize)})`
      continue
    }
    uploadFile(file)
  }
}

async function uploadFile(file: File) {
  const entry: FileInfo = {
    name: file.name,
    size: file.size,
    progress: 0,
  }

  if (props.multiple) {
    files.value = [...files.value, entry]
  } else {
    files.value = [entry]
  }

  try {
    const formData = new FormData()
    formData.append('file', file)

    const response = await $fetch<{ id?: string; fileId?: string; url?: string; downloadUrl?: string; mimeType?: string }>('/api/upload', {
      method: 'POST',
      body: formData,
      onUploadProgress(event: any) {
        if (event.total) {
          entry.progress = Math.round((event.loaded / event.total) * 100)
          files.value = [...files.value]
        }
      },
    })

    const fileId = response.id ?? response.fileId
    if (!fileId) {
      throw new Error('Upload response did not include a file ID')
    }

    entry.id = fileId
    entry.url = response.url
    entry.downloadUrl = response.downloadUrl
    entry.mimeType = response.mimeType
    entry.progress = 100
    files.value = [...files.value]
    emitChange()
  } catch {
    entry.error = '上傳失敗'
    entry.progress = undefined
    files.value = [...files.value]
  }
}

function removeFile(index: number) {
  files.value = files.value.filter((_, i) => i !== index)
  emitChange()
}
</script>

<template>
  <div class="space-y-3">
    <!-- Drop zone -->
    <div
      v-if="!files.some(file => file.missing)"
      data-readonly-block
      class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 transition-colors"
      :class="
        isDragging
          ? 'border-teal-500 bg-teal-50'
          : 'border-gray-300 bg-gray-50 hover:border-teal-400 hover:bg-teal-50/30'
      "
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
      @click="triggerInput"
    >
      <LucideUploadCloud class="mb-2 h-8 w-8 text-gray-400" />
      <p class="text-sm text-gray-600">
        {{ label || '拖放檔案至此，或' }}<span class="font-medium text-teal-700">點擊選擇檔案</span>
      </p>
      <p class="mt-1 text-xs text-gray-400">
        {{ accept === '*' ? '所有格式' : accept }} ・上限 {{ formatSize(maxSize) }}
      </p>

      <input
        ref="fileInput"
        type="file"
        class="hidden"
        :accept="accept"
        :multiple="multiple"
        @change="onFileChange"
      />
    </div>

    <!-- Error -->
    <p v-if="uploadError" class="text-xs text-red-600">
      {{ uploadError }}
    </p>

    <!-- File list -->
    <ul v-if="files.length" class="space-y-2">
      <li
        v-for="(file, index) in files"
        :key="index"
        class="flex items-center gap-3 rounded-lg border border-gray-200 bg-white px-4 py-2.5"
      >
        <LucideFile class="h-4 w-4 shrink-0 text-gray-400" />

        <div class="min-w-0 flex-1">
          <p class="truncate text-sm text-gray-700">{{ file.name }}</p>
          <p v-if="file.size" class="text-xs text-gray-400">{{ formatSize(file.size) }}</p>

          <div
            v-if="file.progress != null && file.progress < 100"
            class="mt-1 h-1 w-full overflow-hidden rounded-full bg-gray-200"
          >
            <div
              class="h-full rounded-full bg-teal-500 transition-all duration-300"
              :style="{ width: `${file.progress}%` }"
            />
          </div>

          <p v-if="file.error" class="text-xs text-red-600">{{ file.error }}</p>
          <p v-if="file.missing" class="text-xs font-medium text-amber-700">附件已於結案後清除</p>
        </div>

        <button
          v-if="canPreviewPdf(file)"
          type="button"
          data-readonly-allowed
          class="rounded p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-teal-700"
          title="瀏覽 PDF"
          @click.stop="previewFile(file)"
        >
          <LucideEye class="h-4 w-4" />
        </button>

        <button
          v-if="canDownloadFile(file)"
          type="button"
          data-readonly-allowed
          class="rounded p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-teal-700"
          title="下載檔案"
          @click.stop="downloadFile(file)"
        >
          <LucideDownload class="h-4 w-4" />
        </button>

        <button
          v-if="!file.missing"
          type="button"
          class="rounded p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-red-600"
          title="移除檔案"
          @click.stop="removeFile(index)"
        >
          <LucideX class="h-4 w-4" />
        </button>
      </li>
    </ul>
  </div>
</template>
