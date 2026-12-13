import html2canvas from 'html2canvas-pro'
import { jsPDF } from 'jspdf'

const MARGIN_MM = 12
const CONTENT_WIDTH_MM = 186
const CONTENT_HEIGHT_MM = 273
const KEEP_TOGETHER = [
  'header',
  'h2',
  'h3',
  '.print-grid',
  '.print-summary-charges',
  '.print-summary-item:not(.print-summary-item-with-photos)',
  '.print-summary-item-with-photos > :not(.print-summary-photos)',
  '.print-summary-photo-grid img',
  '.print-summary-photos h4',
  '.print-notes',
  'table tr',
].join(', ')

interface VerticalBounds {
  top: number
  bottom: number
}

// Reuse the browser's decoded image. In particular, evidence photos are served
// by an authenticated endpoint and its no-store response would otherwise reload per page.
function snapshotImage(image: HTMLImageElement, bySource: Map<string, string>): string {
  const source = image.currentSrc || image.src
  const existing = bySource.get(source)
  if (existing) return existing
  if (!image.complete || !image.naturalWidth || !image.naturalHeight) {
    throw new Error(`無法載入結案紀錄圖片（${image.alt}）`)
  }
  if (source.startsWith('data:')) return source

  const imageCanvas = document.createElement('canvas')
  const scale = Math.min(1, 1500 / Math.max(image.naturalWidth, image.naturalHeight))
  imageCanvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  imageCanvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = imageCanvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('無法建立結案紀錄圖片')

  try {
    context.fillStyle = '#fff'
    context.fillRect(0, 0, imageCanvas.width, imageCanvas.height)
    context.drawImage(image, 0, 0, imageCanvas.width, imageCanvas.height)
    const signature = image.hasAttribute('data-print-signature')
    const snapshot = imageCanvas.toDataURL(signature ? 'image/png' : 'image/jpeg', 0.9)
    bySource.set(source, snapshot)
    return snapshot
  } finally {
    imageCanvas.width = 0
    imageCanvas.height = 0
  }
}

function pageEnd(start: number, limit: number, total: number, blocks: VerticalBounds[]): number {
  if (start + limit >= total) return total
  let end = start + limit

  // An item taller than a sheet must be allowed to continue across sheets.
  for (const block of blocks) {
    if (block.top > start && block.top < end && block.bottom > end && block.bottom - block.top <= limit) {
      end = block.top
    }
  }

  return end
}

/** Render the same prepared document as the existing case closure print action. */
export async function renderCaseClosurePdf(printArea: HTMLElement, signal?: AbortSignal): Promise<Blob> {
  signal?.throwIfAborted()

  const sections = printArea.querySelectorAll<HTMLElement>(
    ':scope > [data-print-intro-pages] > .print-intro-page, :scope > .print-start-page',
  )
  if (!sections.length) throw new Error('找不到可下載的結案紀錄')

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  pdf.setProperties({ title: '活動結案紀錄' })

  const stagingArea = printArea.cloneNode(false) as HTMLElement
  stagingArea.dataset.exportingPdf = ''
  document.body.append(stagingArea)
  const imageSnapshots = new Map<string, string>()
  let pages = 0

  try {
    for (const section of sections) {
      signal?.throwIfAborted()
      const target = section.cloneNode(true) as HTMLElement
      const originalImages = section.querySelectorAll<HTMLImageElement>('img')
      target.querySelectorAll<HTMLImageElement>('img').forEach((image, index) => {
        image.src = snapshotImage(originalImages[index]!, imageSnapshots)
      })
      stagingArea.replaceChildren(target)

      const bounds = target.getBoundingClientRect()
      const width = Math.ceil(bounds.width)
      const total = Math.ceil(bounds.height)
      if (!width || !total) throw new Error('無法排版結案紀錄')

      const mmPerPixel = CONTENT_WIDTH_MM / width
      const sheetHeight = Math.floor(CONTENT_HEIGHT_MM / mmPerPixel)
      const relativeBounds = (node: HTMLElement): VerticalBounds => {
        const box = node.getBoundingClientRect()
        // Adjacent table rows must round a shared border to the same pixel.
        return { top: Math.round(box.top - bounds.top), bottom: Math.round(box.bottom - bounds.top) }
      }
      const blocks = Array.from(target.querySelectorAll<HTMLElement>(KEEP_TOGETHER), relativeBounds)
        .sort((a, b) => b.top - a.top)
      const tableHeaders = Array.from(target.querySelectorAll('table')).flatMap(table => table.tHead ? [{
        heading: relativeBounds(table.tHead),
        bottom: relativeBounds(table).bottom,
      }] : [])

      const addSlice = async (top: number, height: number, pageTop = 0) => {
        const canvas = await html2canvas(target, {
          y: top,
          height,
          width,
          scale: 2,
          scrollX: 0,
          scrollY: 0,
          windowWidth: document.documentElement.clientWidth,
          backgroundColor: '#fff',
          logging: false,
          signal,
          iframeContainer: stagingArea,
          ignoreElements: element => element.parentElement === document.body && element !== stagingArea,
          onclone: (_document, clone) => {
            // The source is offscreen to keep it out of the download interface.
            clone.parentElement?.style.setProperty('left', '0')
          },
        })

        try {
          signal?.throwIfAborted()
          pdf.addImage(
            canvas.toDataURL('image/jpeg', 0.93),
            'JPEG',
            MARGIN_MM,
            MARGIN_MM + pageTop * mmPerPixel,
            CONTENT_WIDTH_MM,
            height * mmPerPixel,
          )
        } finally {
          canvas.width = 0
          canvas.height = 0
        }
      }

      for (let cursor = 0; cursor < total;) {
        signal?.throwIfAborted()
        if (pages > 0) pdf.addPage()
        pages++

        const repeated = tableHeaders.find(({ heading, bottom }) =>
          cursor >= heading.bottom && cursor < bottom && heading.bottom - heading.top < sheetHeight / 2,
        )?.heading
        const headingHeight = repeated ? repeated.bottom - repeated.top : 0
        const end = pageEnd(cursor, sheetHeight - headingHeight, total, blocks)
        if (repeated && headingHeight) await addSlice(repeated.top, headingHeight)
        await addSlice(cursor, end - cursor, headingHeight)
        cursor = end
      }
    }
    if (!pages) throw new Error('結案紀錄沒有可下載的頁面')
    return pdf.output('blob')
  } finally {
    stagingArea.remove()
  }
}
