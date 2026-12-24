import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../constants/venues.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { venueIdAliases } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

// Expected values were taken from the former Laravel backend, which wrote those records.
test('venue aliases match every id older records carry', () => {
  assert.deepEqual(venueIdAliases('warehouse-1'), ['warehouse-1', 'warehouse_1'])
  assert.deepEqual(venueIdAliases('mens-bathhouse'), ['mens-bathhouse', 'mens_bathhouse', 'male_bathhouse', 'male-bathhouse'])
  assert.deepEqual(venueIdAliases('creative-street-full'), ['creative-street-full', 'creative_street_full', 'cultural_street_full', 'cultural-street-full'])
  assert.deepEqual(venueIdAliases('art-realm-space'), ['art-realm-space', 'art_realm_space', 'art-realm', 'art_realm', '藝境空間'])
  assert.deepEqual(venueIdAliases('kitchen'), ['kitchen'])
})

test('a legacy ID gives the same venue, listed first', () => {
  assert.deepEqual(venueIdAliases('辦公廳舍中庭'), ['辦公廳舍中庭', 'office-courtyard', 'office_courtyard'])
  assert.deepEqual(venueIdAliases('cultural-street-full'), ['cultural-street-full', 'creative-street-full', 'creative_street_full', 'cultural_street_full'])
})

test('an unknown ID is returned alone, trimmed', () => {
  assert.deepEqual(venueIdAliases(' unknown-venue '), ['unknown-venue', 'unknown_venue'])
})
