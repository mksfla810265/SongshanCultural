import { sql } from 'drizzle-orm'
import { venueIdAliases } from '@vms/shared/constants/venues.ts'
import type { Database } from '../src/db/client.ts'
import { venueEquipmentItems } from '../src/db/schema.ts'
import { EQUIPMENT_ROWS, NORTH_FACTORY_SIDE_QUANTITIES, type EquipmentRow } from './data/venue-equipment.ts'
import type { Seeder } from './seeder.ts'

/** Venues each source document covers, by the venue name it uses. */
const SOURCE_VENUES: Record<string, string[]> = {
  倉庫群: ['warehouse-1', 'warehouse-2', 'warehouse-3', 'warehouse-4', 'warehouse-5'],
  創意空間: ['creative-space'],
  南向製菸工廠一樓: ['south-tobacco-factory'],
  多功能展演廳: ['multi-function-hall'],
  巴洛克花園: ['baroque-garden'],
  文創大街: ['creative-street-full', 'creative-street-east', 'creative-street-west'],
  '椰林大道+椰林口': ['coconut-boulevard', 'coconut-entrance'],
  檢查室: ['inspection-room'],
  藝巷空間: ['art-alley-space'],
  藝異空間: ['art-different-space'],
  藝思空間: ['art-thought-space'],
  '西向商業空間B1-炊事場': ['kitchen'],
  '西向商業空間B2-男澡堂': ['mens-bathhouse'],
  '辦公廳舍前庭(小圓環)': ['small-roundabout'],
  辦公廳舍中庭: ['office-courtyard'],
}

/** 北向製菸工廠 is listed once per hall, so the halves can carry their own quantities. */
const NORTH_FACTORY_HALLS = ['north-tobacco-factory', 'north-tobacco-factory-east', 'north-tobacco-factory-west']

/** The venue_ids of each row a source row becomes, every venue with all its aliases. */
function venueIdGroups(row: EquipmentRow): string[][] {
  if (row.sourceVenueName === '北向製菸工廠') return NORTH_FACTORY_HALLS.map(venueIdAliases)
  const venues = row.canonicalVenueIds ?? SOURCE_VENUES[row.sourceVenueName] ?? []
  return [[...new Set(venues.flatMap(venueIdAliases))]]
}

function quantityFor(row: EquipmentRow, venueIds: string[]): number {
  const isFactoryHalf = venueIds.includes('north-tobacco-factory-east') || venueIds.includes('north-tobacco-factory-west')
  return isFactoryHalf ? NORTH_FACTORY_SIDE_QUANTITIES[row.equipmentName] ?? row.quantity : row.quantity
}

/** The table's rows, in id order; sort_order is the source row's position. */
export function equipmentRows() {
  return EQUIPMENT_ROWS.flatMap((row, index) => venueIdGroups(row).map((venueIds) => ({
    sourceVenueName: row.sourceVenueName,
    venueIds,
    equipmentName: row.equipmentName,
    dimensions: row.dimensions,
    quantity: quantityFor(row, venueIds),
    unit: row.unit,
    sortOrder: index + 1,
  })))
}

/**
 * Replaces venue_equipment_items. TRUNCATE rather than DELETE, like the
 * Laravel seeder: ids restart at 1, so seeding the same data again gives the
 * same ids (the venue screens send them to the browser).
 */
export const venueEquipmentSeeder: Seeder = {
  name: 'venue-equipment',
  description: '場地設備清單（venue_equipment_items，先清空再寫入）',
  async run(db: Database) {
    const now = new Date()
    const rows = equipmentRows().map((row) => ({ ...row, createdAt: now, updatedAt: now }))
    await db.execute(sql`TRUNCATE TABLE ${venueEquipmentItems}`)
    await db.insert(venueEquipmentItems).values(rows)
    return `寫入 ${rows.length} 筆`
  },
}
