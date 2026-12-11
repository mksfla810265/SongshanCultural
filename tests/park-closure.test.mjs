import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../app/utils/parkClosure.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const { getParkClosureDates, isParkClosureDate } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
)

test('park closures follow the lunar calendar across Gregorian years', () => {
  assert.deepEqual(getParkClosureDates('2025/01/01', '2028/12/31'), [
    '2025-01-28',
    '2026-02-16',
    '2027-02-05',
    '2028-01-25',
  ])
  assert.equal(getParkClosureDates('2000-01-01', '2100-12-31').length, 101)
})

test('park closure excludes only Lunar New Year’s Eve, including at range boundaries', () => {
  assert.equal(isParkClosureDate('2027/02/05'), true)
  assert.equal(isParkClosureDate('2027/02/06'), false)
  assert.deepEqual(getParkClosureDates('2027-02-04', '2027-02-05'), ['2027-02-05'])
  assert.deepEqual(getParkClosureDates('2027-02-05', '2027-02-06'), ['2027-02-05'])
  assert.deepEqual(getParkClosureDates('2027-02-06', '2027-02-28'), [])
})
