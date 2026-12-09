import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../app/utils/printAssets.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source.replace('const ASSET_TIMEOUT_MS = 5000', 'const ASSET_TIMEOUT_MS = 20'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const { preparePrintAssets } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

class PrintImage extends EventTarget {
  complete = true
  decodes = 0
  constructor(src, { background = 0, signature = true, unreadable = false, width = 20, height = 20, rotatePortrait = false } = {}) {
    super()
    this.src = src
    this.signature = signature
    this.unreadable = unreadable
    this.rotatePortrait = rotatePortrait
    this.naturalWidth = width
    this.naturalHeight = height
    this.pixels = new Uint8ClampedArray(width * height * 4).fill(background)
  }
  hasAttribute(name) {
    return (name === 'data-print-signature' && this.signature)
      || (name === 'data-print-rotate-portrait' && this.rotatePortrait)
  }
  async decode() { this.decodes++ }
  ink(x, y, rgba = [0, 0, 0, 255]) { this.pixels.set(rgba, (y * this.naturalWidth + x) * 4) }
}

function printDOM(images) {
  let canvases = 0
  const transforms = []
  globalThis.document = {
    fonts: { ready: Promise.resolve() },
    createElement(tag) {
      assert.equal(tag, 'canvas')
      canvases++
      const canvas = {
        getContext() {
          return {
            drawImage(image) { canvas.drawn = image },
            translate(x, y) { transforms.push(['translate', x, y]) },
            rotate(angle) { transforms.push(['rotate', angle]) },
            getImageData() {
              if (canvas.drawn.unreadable) throw new Error('Tainted canvas')
              return { data: canvas.drawn.pixels }
            },
          }
        },
        toDataURL: () => `data:image/png;cropped=${canvas.width}x${canvas.height}`,
      }
      return canvas
    },
  }
  globalThis.requestAnimationFrame = callback => { callback(); return 1 }
  return { root: { querySelectorAll: () => images }, canvases: () => canvases, transforms }
}

test('transparent signatures are trimmed with a two-pixel fringe; unrelated print images stay untouched', async () => {
  const signature = new PrintImage('transparent-signature')
  signature.ink(7, 8)
  signature.ink(10, 11, [220, 220, 220, 80])
  const logo = new PrintImage('logo', { signature: false })
  logo.ink(9, 9)
  const dom = printDOM([signature, logo])
  await preparePrintAssets(dom.root)
  assert.equal(signature.src, 'data:image/png;cropped=8x8')
  assert.equal(logo.src, 'logo')
  assert.ok(signature.decodes >= 2)
  assert.ok(logo.decodes >= 1)
})

test('white backgrounds preserve faint gray ink and identical copies are cropped once across repeated printing', async () => {
  const first = new PrintImage('white-signature', { background: 255 })
  first.ink(7, 8, [247, 247, 247, 255])
  first.ink(10, 11, [247, 247, 247, 255])
  const second = new PrintImage('white-signature', { background: 255 })
  const dom = printDOM([first, second])
  await preparePrintAssets(dom.root)
  assert.equal(first.src, 'data:image/png;cropped=8x8')
  assert.equal(second.src, first.src)
  assert.equal(dom.canvases(), 2)
  await preparePrintAssets(dom.root)
  assert.equal(dom.canvases(), 2)
  // Vue may restore the bound original source before another print.
  first.src = 'white-signature'
  await preparePrintAssets(dom.root)
  assert.equal(first.src, second.src)
  assert.equal(dom.canvases(), 2)
})

test('blank, broken and cross-origin signatures retain their original sources', async () => {
  const transparent = new PrintImage('blank-transparent')
  const white = new PrintImage('blank-white', { background: 255 })
  const unreadable = new PrintImage('cross-origin', { unreadable: true })
  const broken = new PrintImage('broken')
  broken.naturalWidth = 0
  const images = [transparent, white, unreadable, broken]
  await preparePrintAssets(printDOM(images).root)
  assert.deepEqual(images.map(image => image.src), ['blank-transparent', 'blank-white', 'cross-origin', 'broken'])
})

test('marked portrait signatures rotate counterclockwise at their cropped aspect ratio', async () => {
  const portrait = new PrintImage('shared-portrait', { width: 10, height: 30 })
  const rotated = new PrintImage('shared-portrait', { width: 10, height: 30, rotatePortrait: true })
  for (const image of [portrait, rotated]) {
    image.ink(2, 6)
    image.ink(5, 21)
  }

  const dom = printDOM([portrait, rotated])
  await preparePrintAssets(dom.root)
  assert.equal(portrait.src, 'data:image/png;cropped=8x20')
  assert.equal(rotated.src, 'data:image/png;cropped=20x8')
  assert.deepEqual(dom.transforms, [['translate', 0, 8], ['rotate', -Math.PI / 2]])

  await preparePrintAssets(dom.root)
  assert.equal(dom.canvases(), 4)
})

test('pending fonts, image loading and decoding are bounded so printing can continue', async () => {
  const pending = new PrintImage('pending')
  pending.complete = false
  const decoding = new PrintImage('decoding', { signature: false })
  decoding.decode = () => new Promise(() => {})
  const dom = printDOM([pending, decoding])
  document.fonts.ready = new Promise(() => {})
  await preparePrintAssets(dom.root)
  assert.equal(pending.src, 'pending')
  assert.equal(dom.canvases(), 0)
  pending.complete = true
  pending.ink(7, 8)
  await preparePrintAssets(dom.root)
  assert.equal(pending.src, 'data:image/png;cropped=5x5')
  await preparePrintAssets(null)
})
