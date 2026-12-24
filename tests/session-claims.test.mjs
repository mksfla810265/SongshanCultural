import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../server/utils/session.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})
const moduleExports = {}
new Function('exports', 'require', outputText)(moduleExports, () => ({}))
const { readClaimedUserId } = moduleExports

function tokenWithPayload(payload) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`
}

test('reads the subject from whichever claim the backend uses', () => {
  assert.equal(readClaimedUserId(tokenWithPayload({ sub: 42 })), '42')
  assert.equal(readClaimedUserId(tokenWithPayload({ userId: 'staff-7' })), 'staff-7')
  assert.equal(readClaimedUserId(tokenWithPayload({ id: 'u_01HXY' })), 'u_01HXY')
})

test('a token without a subject yields no id', () => {
  assert.equal(readClaimedUserId(tokenWithPayload({ role: 'admin' })), undefined)
})

test('tokens that cannot be read are reported as unknown', () => {
  assert.equal(readClaimedUserId('12|opaque-personal-access-token'), 'unknown')
  assert.equal(readClaimedUserId('a.not-json.c'), 'unknown')
  assert.equal(readClaimedUserId(''), 'unknown')
})

test('an id that is unsafe to put in a log line or header is not passed on', () => {
  assert.equal(readClaimedUserId(tokenWithPayload({ sub: '1 | ip=10.0.0.1' })), 'unknown')
  assert.equal(readClaimedUserId(tokenWithPayload({ sub: 'a\nb' })), 'unknown')
  assert.equal(readClaimedUserId(tokenWithPayload({ sub: { nested: true } })), 'unknown')
})
