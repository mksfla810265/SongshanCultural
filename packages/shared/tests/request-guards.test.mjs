import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../http/requestGuards.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const {
  isCanonicalRequestPath,
  resolveClientIp,
} = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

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
