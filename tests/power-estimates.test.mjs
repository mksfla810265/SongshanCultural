import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

async function tsUrl(path, replacements = {}) {
  let source = await readFile(new URL(path, import.meta.url), 'utf8')
  for (const [from, to] of Object.entries(replacements)) source = source.replace(from, to)
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
  return `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
}
const venues = await tsUrl('../shared/constants/venues.ts')
const { buildDeviceEstimates } = await import(await tsUrl('../shared/utils/power-estimates.ts', { '../constants/venues': venues }))
const { calculateElectricityCompletionPercent } = await import(await tsUrl('../shared/utils/electricity-progress.ts'))
const group = (venueId, amps) => ({ venueId, supplies: amps.map((a, i) => ({ sourceKey: `s${i + 1}`, connector: '大美規快速接頭', maxAvailablePower: `${a}A` })) })

test('one, two and four devices produce independently keyed blocks', () => {
  const groups = [group('warehouse-3', [400]), group('baroque-garden', [75, 75]), group('north-tobacco-factory', [50, 50, 75, 75])]
  const result = buildDeviceEstimates(groups, [])
  assert.equal(result.length, 7)
  assert.equal(new Set(result.map(r => r.key)).size, 7)
  assert.equal(result.at(-1).label, '第四電源供應設備')
  const saved = result.map((r, i) => ({ ...r, phaseR: i }))
  assert.deepEqual(buildDeviceEstimates(groups, saved).map(r => r.phaseR), [0, 1, 2, 3, 4, 5, 6])
})

test('single-device legacy data maps once; multi-device legacy stays unassigned', () => {
  const old = { venueId: 'warehouse-3', breakerAmps: 80, phaseR: 0 }
  const single = buildDeviceEstimates([group('warehouse-3', [400])], [old])
  assert.equal(single[0].sourceKey, 's1')
  assert.equal(single[0].breakerAmps, 80)
  const multiple = buildDeviceEstimates([group('warehouse-3', [75, 75])], [old])
  assert.deepEqual(multiple.map(r => r.breakerAmps), [null, null, 80])
  assert.equal(multiple[2].sourceKey, null)
  assert.deepEqual(buildDeviceEstimates([group('warehouse-3', [75, 75])], multiple), multiple)
})

test('optional estimates never change completion percentage or its denominator', () => {
  const complete = { needsElectricity: true, needs24Hour: false, needsOutdoorPower: false, electricianName: '技師', electricianPhone: '0912345678', electricianLicenseFileId: 'license' }
  const empty = buildDeviceEstimates([group('baroque-garden', [75, 75])], [])
  assert.equal(calculateElectricityCompletionPercent({ ...complete, powerEstimates: empty }), 100)
  assert.equal(calculateElectricityCompletionPercent({ ...complete, powerEstimates: [{ phaseR: 20 }] }), 100)
  const incomplete = { ...complete, electricianName: '' }
  assert.equal(calculateElectricityCompletionPercent({ ...incomplete, powerEstimates: empty }), calculateElectricityCompletionPercent(incomplete))
})
