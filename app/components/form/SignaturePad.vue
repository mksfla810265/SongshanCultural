<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue?: string
    width?: number
    height?: number
    label?: string
  }>(),
  {
    modelValue: '',
    width: 400,
    height: 200,
    label: '簽名',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const isDrawing = ref(false)
const hasContent = ref(!!props.modelValue)
const history = ref<ImageData[]>([])

let ctx: CanvasRenderingContext2D | null = null

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.strokeStyle = '#1e293b'
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (props.modelValue) {
    const img = new Image()
    img.onload = () => {
      ctx?.drawImage(img, 0, 0)
      hasContent.value = true
    }
    img.src = props.modelValue
  }
})

watch(
  () => props.modelValue,
  (value) => {
    if (!ctx || !canvasRef.value) return
    if (!value) {
      ctx.clearRect(0, 0, canvasRef.value.width, canvasRef.value.height)
      hasContent.value = false
      return
    }

    const img = new Image()
    img.onload = () => {
      if (!ctx || !canvasRef.value) return
      ctx.clearRect(0, 0, canvasRef.value.width, canvasRef.value.height)
      ctx.drawImage(img, 0, 0)
      hasContent.value = true
    }
    img.src = value
  },
)

function getPos(e: MouseEvent | TouchEvent): { x: number; y: number } {
  const canvas = canvasRef.value!
  const rect = canvas.getBoundingClientRect()
  const scaleX = canvas.width / rect.width
  const scaleY = canvas.height / rect.height

  if ('touches' in e) {
    const touch = e.touches[0]
    return {
      x: (touch.clientX - rect.left) * scaleX,
      y: (touch.clientY - rect.top) * scaleY,
    }
  }

  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY,
  }
}

function startDraw(e: MouseEvent | TouchEvent) {
  if (!ctx || !canvasRef.value) return
  e.preventDefault()

  history.value.push(ctx.getImageData(0, 0, canvasRef.value.width, canvasRef.value.height))
  isDrawing.value = true

  const pos = getPos(e)
  ctx.beginPath()
  ctx.moveTo(pos.x, pos.y)
}

function draw(e: MouseEvent | TouchEvent) {
  if (!isDrawing.value || !ctx) return
  e.preventDefault()

  const pos = getPos(e)
  ctx.lineTo(pos.x, pos.y)
  ctx.stroke()
  hasContent.value = true
}

function endDraw() {
  if (!isDrawing.value) return
  isDrawing.value = false
  emitValue()
}

function emitValue() {
  const canvas = canvasRef.value
  if (!canvas) return
  emit('update:modelValue', canvas.toDataURL('image/png'))
}

function clear() {
  if (!ctx || !canvasRef.value) return
  ctx.clearRect(0, 0, canvasRef.value.width, canvasRef.value.height)
  hasContent.value = false
  history.value = []
  emit('update:modelValue', '')
}

function undo() {
  if (!ctx || !canvasRef.value || !history.value.length) return

  const prev = history.value.pop()
  if (!prev) return

  ctx.putImageData(prev, 0, 0)
  const data = ctx.getImageData(0, 0, canvasRef.value.width, canvasRef.value.height).data
  hasContent.value = data.some((v, i) => i % 4 === 3 && v > 0)
  emitValue()
}
</script>

<template>
  <div class="space-y-2">
    <label v-if="label" class="block text-sm font-medium text-neutral-700">
      {{ label }}
    </label>

    <div class="relative inline-block rounded-lg border border-neutral-300 bg-white">
      <canvas
        ref="canvasRef"
        :width="width"
        :height="height"
        class="block max-w-full cursor-crosshair touch-none"
        :style="{ width: `${width}px`, height: `${height}px`, maxWidth: '100%', aspectRatio: `${width}/${height}` }"
        @mousedown="startDraw"
        @mousemove="draw"
        @mouseup="endDraw"
        @mouseleave="endDraw"
        @touchstart="startDraw"
        @touchmove="draw"
        @touchend="endDraw"
      />

      <div
        v-if="!hasContent"
        class="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <span class="text-sm text-neutral-400">請在此簽名</span>
      </div>
    </div>

    <div class="flex gap-2">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-50"
        @click="undo"
      >
        <LucideUndo2 class="size-3.5" />
        復原
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-50"
        @click="clear"
      >
        <LucideTrash2 class="size-3.5" />
        清除
      </button>
    </div>
  </div>
</template>
