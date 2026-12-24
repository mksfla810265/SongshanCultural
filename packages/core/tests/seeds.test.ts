import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { DEFAULT_SEEDERS, SEEDERS } from '../seeds/index.ts'
import { equipmentRows } from '../seeds/venue-equipment.ts'
import { powerSupplyRows } from '../seeds/venue-power-supplies.ts'

describe('seed data', () => {
  test('the default run names existing seeders', () => {
    for (const name of DEFAULT_SEEDERS) assert.ok(SEEDERS.some((seeder) => seeder.name === name), name)
  })

  test('equipment: 北向製菸工廠 rows are split per hall, with the halves\' own quantities', () => {
    const lights = equipmentRows()
      .filter((row) => row.sourceVenueName === '北向製菸工廠' && row.equipmentName === 'LED 投射燈PL1-黃光')
    assert.deepEqual(lights.map((row) => [row.venueIds[0], row.quantity]), [
      ['north-tobacco-factory', 400],
      ['north-tobacco-factory-east', 200],
      ['north-tobacco-factory-west', 200],
    ])
    assert.deepEqual(lights[1]!.venueIds, ['north-tobacco-factory-east', 'north_tobacco_factory_east'])
  })

  test('equipment: venue_ids carry every alias, and sort_order follows the source rows', () => {
    const rows = equipmentRows()
    const bathhouse = rows.find((row) => row.sourceVenueName === '西向商業空間B2-男澡堂')!
    assert.deepEqual(bathhouse.venueIds, ['mens-bathhouse', 'mens_bathhouse', 'male_bathhouse', 'male-bathhouse'])
    const orders = rows.map((row) => row.sortOrder)
    assert.deepEqual(orders, [...orders].sort((a, b) => a - b))
    assert.ok(rows.every((row) => row.venueIds.length > 0))
  })

  test('power supplies: one row per venue and source key', () => {
    const rows = powerSupplyRows()
    const keys = rows.map((row) => `${row.venueId}/${row.sourceKey}`)
    assert.equal(new Set(keys).size, rows.length)
    assert.deepEqual(rows.filter((row) => row.venueId === 'north-tobacco-factory').map((row) => row.maxAvailablePower), ['50A', '50A', '75A', '75A'])
  })
})
