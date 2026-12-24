import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { exists, findErrors, SIGNATURE_RULES, validate } from '../server/utils/validation.ts'

const errorsOf = async (input, rules, messages) => {
  try {
    await validate(input, rules, messages)
    return {}
  } catch (error) {
    assert.equal(error.statusCode, 422)
    return error.data.errors
  }
}

describe('request validation', () => {
  test('returns only the fields that have rules', async () => {
    assert.deepEqual(await validate({ a: 'x', b: 1, extra: true }, { a: 'required|string', b: 'integer' }), { a: 'x', b: 1 })
    assert.deepEqual(
      await validate({ list: [{ id: '1', extra: 1 }] }, { list: 'array', 'list.*.id': 'required|string' }),
      { list: [{ id: '1' }] },
    )
  })

  test('reports nested fields by their position', async () => {
    const errors = await errorsOf({ items: [{ name: 'a' }, { name: '' }, {}] }, { items: 'required|array', 'items.*.name': 'required|string' })
    assert.deepEqual(Object.keys(errors), ['items.1.name', 'items.2.name'])
  })

  test('uses the given messages', async () => {
    assert.deepEqual(await errorsOf({}, { name: 'required' }, { 'name.required': '請填寫名稱' }), { name: ['請填寫名稱'] })
  })

  test('nullable accepts null, but not the wrong type', async () => {
    assert.deepEqual(await errorsOf({ a: null }, { a: 'nullable|string' }), {})
    assert.deepEqual(Object.keys(await errorsOf({ a: ['x'] }, { a: 'nullable|string' })), ['a'])
  })

  test('compares sizes by type', async () => {
    assert.deepEqual(Object.keys(await errorsOf({ n: 11, s: 'abc', l: [1, 2] }, { n: 'integer|max:10', s: 'string|max:2', l: 'array|max:1' })), ['n', 's', 'l'])
    assert.deepEqual(await errorsOf({ s: '密碼' }, { s: 'string|max:2' }), {})
  })

  test('compares dates with other fields', async () => {
    const rules = { start: 'required|date', end: 'required|date|after_or_equal:start' }
    assert.deepEqual(await errorsOf({ start: '2027-03-01', end: '2027-03-01' }, rules), {})
    assert.deepEqual(Object.keys(await errorsOf({ start: '2027-03-02', end: '2027-03-01' }, rules)), ['end'])
  })

  test('signatures must be PNG data', async () => {
    const rules = { signature: ['required', ...SIGNATURE_RULES] }
    assert.deepEqual(await errorsOf({ signature: 'data:image/png;base64,AA==' }, rules), {})
    assert.deepEqual(Object.keys(await errorsOf({ signature: 'data:image/svg+xml;base64,AA==' }, rules)), ['signature'])
    assert.deepEqual(Object.keys(await errorsOf({ signature: '' }, rules)), ['signature'])
  })

  test('looks records up only for values that are otherwise valid', async () => {
    const asked = []
    const rule = exists(async (id) => { asked.push(id); return id === 'known' })
    assert.deepEqual(Object.keys(await errorsOf({ ids: ['known', 'other', 5] }, { 'ids.*': ['string', rule] })), ['ids.1', 'ids.2'])
    assert.deepEqual(asked, ['known', 'other'])
  })

  test('keys such as __proto__ stay plain keys', async () => {
    const input = JSON.parse('{"list":{"__proto__":{"polluted":true},"constructor":{"id":"1"}}}')
    await findErrors(input, { 'list.*.id': 'string' })
    await validate(input, { 'list.*.id': 'nullable|string' })
    assert.equal({}.polluted, undefined)
  })
})
