<script setup lang="ts">
const props = withDefaults(defineProps<{
  open: boolean
  label?: string
  initialValue?: string
}>(), {
  label: '簽名',
  initialValue: '',
})

const emit = defineEmits<{
  close: []
  save: [value: string]
}>()

const modalRef = ref<HTMLElement | null>(null)
const canvasHostRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const hasContent = ref(false)

let context: CanvasRenderingContext2D | null = null
let drawing = false
let pixelRatio = 1
let resizeObserver: ResizeObserver | null = null
let previousBodyOverflow = ''
let currentImage = ''

function configureContext() {
  const canvas = canvasRef.value
  if (!canvas) return

  context = canvas.getContext('2d')
  if (!context) return

  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
  context.strokeStyle = '#0f172a'
  context.lineWidth = 3
  context.lineCap = 'round'
  context.lineJoin = 'round'
}

function clearCanvas() {
  const canvas = canvasRef.value
  if (!canvas || !context) return

  context.clearRect(0, 0, canvas.width / pixelRatio, canvas.height / pixelRatio)
  hasContent.value = false
  currentImage = ''
}

function drawImage(value: string) {
  const canvas = canvasRef.value
  if (!canvas || !context || !value) return

  const image = new Image()
  image.onload = () => {
    if (!canvasRef.value || !context) return
    const width = canvasRef.value.width / pixelRatio
    const height = canvasRef.value.height / pixelRatio
    context.clearRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    hasContent.value = true
    currentImage = value
  }
  image.src = value
}

function resizeCanvas() {
  const canvas = canvasRef.value
  const host = canvasHostRef.value
  if (!canvas || !host) return

  const preservedImage = currentImage || (hasContent.value ? canvas.toDataURL('image/png') : '')
  const bounds = host.getBoundingClientRect()
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.max(1, Math.floor(bounds.width * pixelRatio))
  canvas.height = Math.max(1, Math.floor(bounds.height * pixelRatio))
  configureContext()

  if (preservedImage) drawImage(preservedImage)
}

function pointerPosition(event: PointerEvent) {
  const canvas = canvasRef.value!
  const bounds = canvas.getBoundingClientRect()
  return {
    x: event.clientX - bounds.left,
    y: event.clientY - bounds.top,
  }
}

function startDrawing(event: PointerEvent) {
  if (!context || !canvasRef.value) return
  event.preventDefault()
  canvasRef.value.setPointerCapture(event.pointerId)
  drawing = true
  const position = pointerPosition(event)
  context.beginPath()
  context.moveTo(position.x, position.y)
}

function draw(event: PointerEvent) {
  if (!drawing || !context) return
  event.preventDefault()
  const position = pointerPosition(event)
  context.lineTo(position.x, position.y)
  context.stroke()
  hasContent.value = true
}

function stopDrawing(event?: PointerEvent) {
  if (!drawing) return
  drawing = false
  if (event && canvasRef.value?.hasPointerCapture(event.pointerId)) {
    canvasRef.value.releasePointerCapture(event.pointerId)
  }
  currentImage = canvasRef.value?.toDataURL('image/png') ?? ''
}

function save() {
  const canvas = canvasRef.value
  if (!canvas || !hasContent.value) return
  emit('save', canvas.toDataURL('image/png'))
}

async function tryMobileLandscape() {
  if (!window.matchMedia('(max-width: 767px)').matches || !modalRef.value) return

  try {
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      await modalRef.value.requestFullscreen({ navigationUI: 'hide' })
    }
  }
  catch {
    // Mobile browsers may block fullscreen; the CSS landscape fallback remains active.
  }

  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>
    }
    await orientation.lock?.('landscape')
  }
  catch {
    // Orientation locking is not supported on every mobile browser.
  }
}

async function restoreScreen() {
  try {
    const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void }
    orientation.unlock?.()
  }
  catch {
    // No action is needed when orientation unlock is unsupported.
  }

  try {
    if (document.fullscreenElement === modalRef.value) await document.exitFullscreen()
  }
  catch {
    // Fullscreen may already have been closed by the browser.
  }
}

async function close() {
  await restoreScreen()
  emit('close')
}

async function openModal() {
  previousBodyOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  currentImage = props.initialValue
  hasContent.value = Boolean(currentImage)

  await nextTick()
  resizeObserver?.disconnect()
  resizeObserver = new ResizeObserver(resizeCanvas)
  if (canvasHostRef.value) resizeObserver.observe(canvasHostRef.value)
  resizeCanvas()
  if (currentImage) drawImage(currentImage)
  modalRef.value?.focus()
  await tryMobileLandscape()
}

function cleanup() {
  resizeObserver?.disconnect()
  resizeObserver = null
  document.body.style.overflow = previousBodyOverflow
  context = null
  drawing = false
}

watch(() => props.open, async (open) => {
  if (open) {
    await openModal()
  }
  else {
    cleanup()
  }
})

onBeforeUnmount(() => {
  cleanup()
  void restoreScreen()
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      ref="modalRef"
      class="signature-modal-shell fixed inset-0 z-[100] overflow-hidden bg-slate-950"
      role="dialog"
      aria-modal="true"
      :aria-label="`${label}全螢幕簽名`"
      tabindex="-1"
      @keydown.esc="close"
    >
      <div class="signature-modal-landscape flex h-full min-h-0 w-full flex-col bg-slate-100">
        <header class="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div class="min-w-0">
            <h2 class="truncate text-base font-bold text-slate-900 sm:text-lg">{{ label }}</h2>
            <p class="mt-0.5 text-xs text-slate-500">請在下方空白區域完成簽名</p>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              @click="clearCanvas"
            >
              <LucideEraser class="h-4 w-4" />
              清除
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              @click="close"
            >
              <LucideX class="h-4 w-4" />
              取消
            </button>
          </div>
        </header>

        <main class="flex min-h-0 flex-1 p-3 sm:p-5">
          <div
            ref="canvasHostRef"
            class="relative min-h-0 flex-1 overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-white shadow-inner"
          >
            <canvas
              ref="canvasRef"
              class="absolute inset-0 h-full w-full cursor-crosshair touch-none"
              @pointerdown="startDrawing"
              @pointermove="draw"
              @pointerup="stopDrawing"
              @pointercancel="stopDrawing"
            />
            <div
              v-if="!hasContent"
              class="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-medium text-slate-300 sm:text-base"
            >
              請在此簽名
            </div>
          </div>
        </main>

        <footer class="flex shrink-0 items-center justify-between gap-4 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
          <p class="hidden text-xs text-slate-500 sm:block">手機會以橫向全螢幕模式開啟；若瀏覽器未自動旋轉，請將裝置轉為橫向。</p>
          <button
            type="button"
            class="ml-auto inline-flex min-w-32 items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="!hasContent"
            @click="save"
          >
            <LucideSave class="h-4 w-4" />
            儲存簽名
          </button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
@media (max-width: 767px) and (orientation: portrait) {
  .signature-modal-landscape {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 100vh;
    height: 100vw;
    transform: translate(-50%, -50%) rotate(90deg);
    transform-origin: center;
  }
}
</style>
