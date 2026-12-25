const ASSET_TIMEOUT_MS = 5000
const preparedSignatures = new WeakMap<HTMLImageElement, { source: string; result: string }>()

function bounded<T>(promise: Promise<T>, fallback: T, timeout = ASSET_TIMEOUT_MS): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), timeout)
    promise.then(value => {
      clearTimeout(timer)
      resolve(value)
    }, () => {
      clearTimeout(timer)
      resolve(fallback)
    })
  })
}

async function waitForImage(image: HTMLImageElement): Promise<boolean> {
  if (!image.complete) {
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer)
        image.removeEventListener('load', finish)
        image.removeEventListener('error', finish)
        resolve()
      }
      const timer = setTimeout(finish, ASSET_TIMEOUT_MS)
      image.addEventListener('load', finish, { once: true })
      image.addEventListener('error', finish, { once: true })
      if (image.complete) finish()
    })
  }
  if (!image.complete || !image.naturalWidth || !image.naturalHeight) return false
  if (typeof image.decode === 'function') await bounded(image.decode(), undefined)
  return true
}

/** Trim blank canvas for screen previews and print without changing the original signature. */
export function prepareSignature(image: HTMLImageElement, source: string, rotatePortrait: boolean): string {
  if (!image.complete || !image.naturalWidth || !image.naturalHeight) return source
  try {
    const canvas = document.createElement('canvas')
    const width = canvas.width = image.naturalWidth
    const height = canvas.height = image.naturalHeight
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return source
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, width, height)
    let left = width
    let top = height
    let right = -1
    let bottom = -1
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4
        // Measure visible ink against white, including faint and translucent strokes.
        const darkness = (255 - Math.min(data[offset]!, data[offset + 1]!, data[offset + 2]!)) * data[offset + 3]! / 255
        if (darkness < 5) continue
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x)
        bottom = Math.max(bottom, y)
      }
    }
    if (right < left) return source
    // Keep a small fringe so antialiased edges are not clipped.
    left = Math.max(0, left - 2)
    top = Math.max(0, top - 2)
    right = Math.min(width - 1, right + 2)
    bottom = Math.min(height - 1, bottom + 2)
    if (!rotatePortrait && left === 0 && top === 0 && right === width - 1 && bottom === height - 1) return source

    const croppedWidth = right - left + 1
    const croppedHeight = bottom - top + 1
    const cropped = document.createElement('canvas')
    cropped.width = rotatePortrait ? croppedHeight : croppedWidth
    cropped.height = rotatePortrait ? croppedWidth : croppedHeight
    const croppedContext = cropped.getContext('2d')
    if (!croppedContext) return source
    if (rotatePortrait) {
      croppedContext.translate(0, croppedWidth)
      croppedContext.rotate(-Math.PI / 2)
    }
    croppedContext.drawImage(canvas, left, top, croppedWidth, croppedHeight, 0, 0, croppedWidth, croppedHeight)
    return cropped.toDataURL('image/png')
  } catch {
    // Cross-origin or unreadable images can still print unchanged.
    return source
  }
}

async function waitForPaint(): Promise<void> {
  for (let frame = 0; frame < 2; frame++) {
    await bounded(new Promise<void>(resolve => requestAnimationFrame(() => resolve())), undefined, 100)
  }
}

/** Prepare only the rendered print DOM; saved signature data is never changed. */
export async function preparePrintAssets(root: HTMLElement | null): Promise<void> {
  if (!root) return
  const images = Array.from(root.querySelectorAll<HTMLImageElement>('img'))
  await Promise.all([
    document.fonts ? bounded(document.fonts.ready.then(() => undefined), undefined) : Promise.resolve(),
    ...images.map(waitForImage),
  ])
  const bySource = new Map<string, string>()
  const replacements: HTMLImageElement[] = []
  for (const image of images) {
    if (!image.hasAttribute('data-print-signature')) continue
    if (!image.complete || !image.naturalWidth || !image.naturalHeight) continue
    const source = image.src
    if (!source) continue
    const previous = preparedSignatures.get(image)
    if (previous?.result === source) continue
    const rotatePortrait = image.hasAttribute('data-print-rotate-portrait') && image.naturalHeight > image.naturalWidth
    const cacheKey = `${rotatePortrait}:${source}`
    const result = previous?.source === source
      ? previous.result
      : bySource.get(cacheKey) ?? prepareSignature(image, source, rotatePortrait)
    bySource.set(cacheKey, result)
    preparedSignatures.set(image, { source, result })
    if (result !== source) {
      image.src = result
      replacements.push(image)
    }
  }
  await Promise.all(replacements.map(waitForImage))
  await waitForPaint()
}
