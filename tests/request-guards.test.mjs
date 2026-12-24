import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../server/utils/requestGuards.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const {
  isCanonicalRequestPath,
  resolveBackendUrl,
  resolveClientIp,
  sanitizeBackendError,
} = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

const API_BASE = 'http://127.0.0.1:8000/api'

test('ordinary request paths are canonical', () => {
  for (const path of [
    '/',
    '/login',
    '/api/applications/12/basic-info',
    '/api/files/f_01HXY2ZAB3CD/download',
    '/api/admin/business/usage-times/2026-12',
    '/api/admin/venue-ops/activities/7/door-access/venues/%E6%9D%B1%E5%90%91/entries/2026-12-01',
    '/api/admin/business/',
  ]) {
    assert.equal(isCanonicalRequestPath(path), true, path)
  }
})

test('paths a URL parser would rewrite are not canonical', () => {
  for (const path of [
    '/api/admin/business/../staff',
    '/api/admin/business/./staff',
    '/api/admin/business/%2e%2e/staff',
    '/api/admin/business/.%2E/staff',
    '/api/admin/business/%252e%252e/staff',
    '/api/admin/business/a%2Fb',
    '/api/admin/business/a%5Cb',
    '/api/admin/business/a\\b',
    '/api/admin/business/a%09b',
    '/api/admin/business/%zz',
    'api/admin/business',
  ]) {
    assert.equal(isCanonicalRequestPath(path), false, path)
  }
})

test('a literal percent sign inside a value is accepted', () => {
  assert.equal(isCanonicalRequestPath('/api/admin/search/100%25'), true)
})

test('backend URLs are built only for paths that stay under the API base', () => {
  assert.equal(
    resolveBackendUrl(`${API_BASE}/`, '/applications/12/basic-info'),
    `${API_BASE}/applications/12/basic-info`,
  )
  assert.equal(resolveBackendUrl(API_BASE, '/admin/business/'), `${API_BASE}/admin/business/`)

  for (const path of [
    '/admin/business/../../../storage/x',
    '/admin/business/%2e%2e/staff',
    '/files/..',
    '/files/a?b=1',
    '/files/a#b',
    'files/a',
  ]) {
    assert.equal(resolveBackendUrl(API_BASE, path), null, path)
  }
})

test('the forwarded client address cannot be chosen by a direct caller', () => {
  // Direct connection from the internet: the header is ignored.
  assert.equal(resolveClientIp('203.0.113.9', '10.0.0.1'), '203.0.113.9')
  // Behind our own reverse proxy: only the entry that proxy appended counts.
  assert.equal(resolveClientIp('127.0.0.1', '198.51.100.7, 203.0.113.9'), '203.0.113.9')
  assert.equal(resolveClientIp('::ffff:10.1.2.3', '203.0.113.9'), '203.0.113.9')
  // No usable header: fall back to the peer address.
  assert.equal(resolveClientIp('127.0.0.1', undefined), '127.0.0.1')
  assert.equal(resolveClientIp('127.0.0.1', 'not an address'), '127.0.0.1')
})

test('client errors keep only message, code and validation errors', () => {
  assert.deepEqual(
    sanitizeBackendError(422, {
      message: '資料驗證失敗',
      code: 'VALIDATION_FAILED',
      errors: { account: ['帳號已存在'], kwh: '必須為數字', nested: { a: 1 } },
      exception: 'Illuminate\\Validation\\ValidationException',
      file: '/var/www/app/Http/Controllers/StaffController.php',
      trace: [{ file: 'x', line: 1 }],
    }),
    {
      message: '資料驗證失敗',
      data: {
        message: '資料驗證失敗',
        code: 'VALIDATION_FAILED',
        errors: { account: ['帳號已存在'], kwh: ['必須為數字'] },
      },
    },
  )
})

test('server errors never expose the backend message or body', () => {
  assert.deepEqual(
    sanitizeBackendError(500, {
      message: 'SQLSTATE[HY000] [1045] Access denied for user',
      exception: 'PDOException',
      trace: [],
    }),
    { message: 'Backend responded with 500' },
  )
  assert.deepEqual(
    sanitizeBackendError(503, { code: 'MAINTENANCE', message: 'down' }),
    { message: 'Backend responded with 503', data: { code: 'MAINTENANCE' } },
  )
})

test('non-JSON error bodies are dropped entirely', () => {
  assert.deepEqual(sanitizeBackendError(404, '<html>debug page</html>'), {
    message: 'Backend responded with 404',
  })
  assert.deepEqual(sanitizeBackendError(400, null), { message: 'Backend responded with 400' })
})
