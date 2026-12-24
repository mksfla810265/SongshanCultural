import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../server/utils/uploadValidation.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const { inspectUploadPart, MAX_UPLOAD_FILE_SIZE } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
)

const bytes = (...values) => Buffer.from(values)
const PNG = Buffer.concat([bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), Buffer.alloc(16)])
const JPEG = Buffer.concat([bytes(0xff, 0xd8, 0xff, 0xe0), Buffer.alloc(16)])
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)])
const PDF = Buffer.from('%PDF-1.7\n%âãÏÓ\n')
const ZIP = Buffer.concat([bytes(0x50, 0x4b, 0x03, 0x04), Buffer.alloc(16)])
const OLE = Buffer.concat([bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1), Buffer.alloc(16)])
const HTML = Buffer.from('<!doctype html><html><body>hello</body></html>')

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

function inspect(filename, type, data) {
  return inspectUploadPart({ filename, type, data })
}

test('accepts each supported kind and records the type found in the content', () => {
  assert.deepEqual(inspect('場地平面圖.pdf', 'application/pdf', PDF), { ok: true, mimeType: 'application/pdf' })
  assert.deepEqual(inspect('photo.JPG', 'image/jpeg', JPEG), { ok: true, mimeType: 'image/jpeg' })
  assert.deepEqual(inspect('photo.webp', 'image/webp', WEBP), { ok: true, mimeType: 'image/webp' })
  assert.deepEqual(inspect('plan.v2.docx', DOCX, ZIP), { ok: true, mimeType: DOCX })
  assert.deepEqual(inspect('legacy.xls', 'application/vnd.ms-excel', OLE), {
    ok: true,
    mimeType: 'application/vnd.ms-excel',
  })
  assert.deepEqual(inspect('notes.txt', 'text/plain', Buffer.from('備註')), { ok: true, mimeType: 'text/plain' })
})

test('the declared type does not decide what is stored', () => {
  // Windows browsers report .csv as an Excel type.
  assert.deepEqual(inspect('list.csv', 'application/vnd.ms-excel', Buffer.from('a,b\n1,2\n')), {
    ok: true,
    mimeType: 'text/csv',
  })
  // A PNG saved with a .jpg name is recorded as what it is.
  assert.deepEqual(inspect('scan.jpg', 'image/jpeg', PNG), { ok: true, mimeType: 'image/png' })
})

test('rejects content that does not match the extension', () => {
  for (const [filename, type, data] of [
    ['page.png', 'image/png', HTML],
    ['page.pdf', 'application/pdf', HTML],
    ['page.docx', DOCX, HTML],
    ['photo.jpg', 'image/jpeg', PDF],
    ['binary.txt', 'text/plain', bytes(0x4d, 0x5a, 0x00, 0x00)],
    ['empty.pdf', 'application/pdf', Buffer.alloc(0)],
  ]) {
    const result = inspect(filename, type, data)
    assert.equal(result.ok, false, filename)
    assert.match(result.message, /檔案內容與副檔名不符/)
  }
})

test('rejects extensions and names outside the allow-list', () => {
  for (const filename of [
    'page.html',
    'image.svg',
    'script.php',
    'script.php.jpg',
    'script.PHTML.png',
    'archive.zip',
    'noextension',
    '.htaccess',
    '.pdf',
  ]) {
    const result = inspect(filename, 'image/png', PNG)
    assert.equal(result.ok, false, filename)
    assert.match(result.message, /不支援的檔案格式/)
  }

  for (const filename of ['../up.png', 'dir\\up.png', 'line\nbreak.png', `${'a'.repeat(260)}.png`]) {
    const result = inspect(filename, 'image/png', PNG)
    assert.equal(result.ok, false, JSON.stringify(filename))
    assert.match(result.message, /檔名/)
  }
})

test('rejects undeclared or unsupported declared types', () => {
  assert.match(inspect('photo.png', 'text/html', PNG).message, /不支援的檔案類型: text\/html/)
  assert.match(inspect('photo.png', undefined, PNG).message, /不支援的檔案類型: application\/octet-stream/)
})

test('rejects files over the size limit', () => {
  const oversized = Buffer.concat([PNG, Buffer.alloc(MAX_UPLOAD_FILE_SIZE)])
  assert.match(inspect('big.png', 'image/png', oversized).message, /檔案大小超過限制/)
})

test('accepts UTF-16 text exports', () => {
  const utf16 = Buffer.concat([bytes(0xff, 0xfe), Buffer.from('a,b\n', 'utf16le')])
  assert.deepEqual(inspect('export.csv', 'text/csv', utf16), { ok: true, mimeType: 'text/csv' })
})
