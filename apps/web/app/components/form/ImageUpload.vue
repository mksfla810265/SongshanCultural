<script setup lang="ts">
export interface ImageInfo {
  id?: string
  name: string
  size: number
  url?: string
  preview?: string
  width?: number
  height?: number
  progress?: number
  error?: string
}

const props = withDefaults(
  defineProps<{
    accept?: string
    maxSize?: number
    maxWidth?: number
    maxHeight?: number
    modelValue?: ImageInfo | null
  }>(),
  {
    accept: '.jpg,.png',
    maxSize: 20 * 1024 * 1024,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: ImageInfo | null]
}>()

const fileInput = ref<HTMLInputElement | null>(null)
const isDragging = ref(false)
const uploadError = ref('')

const dimensionHelp = computed(() => {
  if (props.maxWidth && props.maxHeight) return `建議尺寸: ${props.maxWidth} × ${props.maxHeight} px 以內`
  if (props.maxWidth) return `最大寬度: ${props.maxWidth} px`
  if (props.maxHeight) return `最大高度: ${props.maxHeight} px`
  return ''
})

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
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
  const file = e.dataTransfer?.files?.[0]
  if (file) handleFile(file)
}

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files?.[0]) handleFile(input.files[0])
  input.value = ''
}

function handleFile(file: File) {
  uploadError.value = ''

  // Validate extension
  const acceptExts = props.accept.split(',').map((e) => e.trim().toLowerCase())
  const ext = '.' + file.name.split('.').pop()?.toLowerCase()
  if (!acceptExts.includes(ext)) {
    uploadError.value = `不支援的格式: ${file.name}，僅接受 ${props.accept}`
    return
  }

  // Validate size
  if (file.size > props.maxSize) {
    uploadError.value = `檔案過大 (上限 ${formatSize(props.maxSize)})`
    return
  }

  // Read and validate dimensions
  const reader = new FileReader()
  reader.onload = (ev) => {
    const dataUrl = ev.target?.result as string
    const img = new Image()
    img.onload = () => {
      if (props.maxWidth && img.width > props.maxWidth) {
        uploadError.value = `圖片寬度超過限制 (${img.width} > ${props.maxWidth} px)`
        return
      }
      if (props.maxHeight && img.height > props.maxHeight) {
        uploadError.value = `圖片高度超過限制 (${img.height} > ${props.maxHeight} px)`
        return
      }
      uploadImage(file, dataUrl, img.width, img.height)
    }
    img.src = dataUrl
  }
  reader.readAsDataURL(file)
}

async function uploadImage(file: File, preview: string, width: number, height: number) {
  const entry: ImageInfo = {
    name: file.name,
    size: file.size,
    preview,
    width,
    height,
    progress: 0,
  }
  emit('update:modelValue', entry)

  try {
    const formData = new FormData()
    formData.append('file', file)

    const response = await $fetch<{ id: string; url: string }>('/api/upload', {
      method: 'POST',
      body: formData,
      onUploadProgress(event) {
        if (event.total) {
          entry.progress = Math.round((event.loaded / event.total) * 100)
          emit('update:modelValue', { ...entry })
        }
      },
    })

    entry.id = response.id
    entry.url = response.url
    entry.progress = 100
    emit('update:modelValue', { ...entry })
  }
  catch {
    entry.error = '上傳失敗'
    entry.progress = undefined
    emit('update:modelValue', { ...entry })
  }
}

function remove() {
  emit('update:modelValue', null)
}
</script>

<template>
  <div class="space-y-3">
    <!-- Preview -->
    <div
      v-if="modelValue?.preview || modelValue?.url"
      class="group relative inline-block overflow-hidden rounded-lg border border-neutral-200"
    >
      <img
        :src="modelValue.preview || modelValue.url"
        :alt="modelValue.name"
        class="max-h-48 max-w-full object-contain"
      />
      <button
        type="button"
        class="absolute right-2 top-2 rounded-full bg-black/50 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
        @click="remove"
      >
        <LucideX class="size-4" />
      </button>

      <!-- Progress overlay -->
      <div
        v-if="modelValue.progress != null && modelValue.progress < 100"
        class="absolute inset-0 flex items-center justify-center bg-black/30"
      >
        <span class="text-sm font-medium text-white">{{ modelValue.progress }}%</span>
      </div>
    </div>

    <!-- Upload zone (when no image) -->
    <div
      v-else
      class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 transition-colors"
      :class="
        isDragging
          ? 'border-primary-400 bg-primary-50'
          : 'border-neutral-300 bg-neutral-50 hover:border-primary-400 hover:bg-primary-50/50'
      "
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
      @click="triggerInput"
    >
      <LucideImagePlus class="mb-2 size-8 text-neutral-400" />
      <p class="text-sm text-neutral-600">
        拖放圖片至此，或<span class="font-medium text-primary-700">點擊選擇圖片</span>
      </p>
      <p class="mt-1 text-xs text-neutral-400">
        {{ accept }} ・上限 {{ formatSize(maxSize) }}
      </p>
    </div>

    <input
      ref="fileInput"
      type="file"
      class="hidden"
      :accept="accept"
      @change="onFileChange"
    />

    <!-- Dimension help -->
    <p v-if="dimensionHelp" class="text-xs text-neutral-500">
      {{ dimensionHelp }}
    </p>

    <!-- Error -->
    <p v-if="uploadError" class="text-xs text-error">
      {{ uploadError }}
    </p>
    <p v-if="modelValue?.error" class="text-xs text-error">
      {{ modelValue.error }}
    </p>
  </div>
</template>
