import type { Database } from '../src/db/client.ts'
import { venuePowerSupplies } from '../src/db/schema.ts'
import type { Seeder } from './seeder.ts'

/**
 * Power supplies of each venue, from the park's equipment documents. Ported
 * from the Laravel VenuePowerSupplySeeder.
 */

const STANDARD_POWER_NOTES = '場地租用外接電力來源，請依電工法規配電及由合格電氣執照人員施作。電源供應盤位置請參照圖面資料。'

type PowerSupplyRow = Omit<typeof venuePowerSupplies.$inferInsert, 'id' | 'createdAt' | 'updatedAt'>
type PowerSupplyFields = Omit<PowerSupplyRow, 'venueId' | 'sourceKey'>

function row(venueId: string, sourceKey: string, data: PowerSupplyFields): PowerSupplyRow {
  return {
    venueId,
    sourceKey,
    dimensions: null,
    voltage: null,
    specification: null,
    maxAvailablePower: null,
    connector: null,
    notes: null,
    sortOrder: 1,
    ...data,
  }
}

/** A 大美規 panel or box at 380/220V, three-phase four-wire. */
const standardSupply = {
  voltage: '380/220V',
  specification: '3相4線',
  connector: '大美規快速接頭',
} as const

const panel = {
  ...standardSupply,
  equipmentType: 'power_supply_panel',
  equipmentName: '電源供應盤 - 大美規快速接頭',
} as const

export function powerSupplyRows(): PowerSupplyRow[] {
  const rows: PowerSupplyRow[] = []

  for (const venueId of ['warehouse-1', 'warehouse-2', 'warehouse-3', 'warehouse-4', 'warehouse-5']) {
    rows.push(row(venueId, 'warehouse-main', {
      ...standardSupply,
      sourceVenueName: '倉庫群',
      equipmentType: 'power_supply_box',
      equipmentName: '電源供應箱 - 大美規快速接頭',
      supplyLabel: '電源供應箱',
      maxAvailablePower: '400A',
      notes: STANDARD_POWER_NOTES,
      sourceDocument: '松山文創園區【倉庫群設備器材技術資料】.pdf',
      sourcePage: 1,
    }))
  }

  rows.push(row('creative-space', 'creative-main', {
    ...standardSupply,
    sourceVenueName: '創意空間',
    equipmentType: 'power_supply_box',
    equipmentName: '電源供應箱 - 大美規快速接頭',
    supplyLabel: '電源供應箱',
    maxAvailablePower: '40A',
    notes: STANDARD_POWER_NOTES,
    sourceDocument: '松山文創園區【創意空間設備器材技術資料】0521.pdf',
    sourcePage: 1,
  }))

  for (const venue of [
    { venueId: 'north-tobacco-factory', sourceKey: 'north', amps: [50, 50, 75, 75] },
    { venueId: 'north-tobacco-factory-east', sourceKey: 'north-east', amps: [50, 75] },
    { venueId: 'north-tobacco-factory-west', sourceKey: 'north-west', amps: [50, 75] },
  ]) {
    for (const [index, amps] of venue.amps.entries()) {
      const number = index + 1
      rows.push(row(venue.venueId, `${venue.sourceKey}-${number}`, {
        ...panel,
        sourceVenueName: '北向製菸工廠',
        supplyLabel: `供給電源 ${number}`,
        maxAvailablePower: `${amps}A`,
        dimensions: '132x1200mm',
        notes: STANDARD_POWER_NOTES,
        sourceDocument: '松山文創園區【北向製菸工廠設備器材技術資料】114.03.07.pdf',
        sourcePage: 2,
        sortOrder: number,
      }))
    }
  }

  for (const [index, amps] of [50, 50].entries()) {
    const number = index + 1
    rows.push(row('south-tobacco-factory', `south-${number}`, {
      ...panel,
      sourceVenueName: '南向製菸工廠一樓',
      supplyLabel: `電源 ${number}`,
      maxAvailablePower: `${amps}A`,
      dimensions: '132x1200mm',
      notes: STANDARD_POWER_NOTES,
      sourceDocument: '松山文創園區【南向製菸工廠設備器材技術資料】.pdf',
      sourcePage: 2,
      sortOrder: number,
    }))
  }

  rows.push(row('multi-function-hall', 'multi-function-hall-1', {
    ...panel,
    sourceVenueName: '多功能展演廳',
    supplyLabel: '供給電源 1',
    maxAvailablePower: '350A',
    notes: `依使用者確認規格更新為 350A、380/220V、3相4線。${STANDARD_POWER_NOTES}`,
    sourceDocument: '使用者確認規格表（2026-09-09）',
    // The confirmed table has no PDF page number.
    sourcePage: 0,
  }))

  for (const number of [1, 2]) {
    rows.push(row('baroque-garden', `baroque-${number}`, {
      ...panel,
      sourceVenueName: '巴洛克花園',
      supplyLabel: `供給電源 ${number}`,
      maxAvailablePower: '75A',
      notes: `依使用者確認規格表（2026-09-09），兩組供電規格皆為 75A。${STANDARD_POWER_NOTES}`,
      sourceDocument: '松山文創園區【巴洛克花園器材設備技術資料】.pdf',
      sourcePage: 1,
      sortOrder: number,
    }))
  }

  for (const [index, supply] of [
    { venueId: 'creative-street-east', key: 'creative-street-east', label: '供給電源：東' },
    { venueId: 'creative-street-west', key: 'creative-street-west', label: '供給電源：西' },
    { venueId: 'creative-street-full', key: 'creative-street-full-east', label: '供給電源：東' },
    { venueId: 'creative-street-full', key: 'creative-street-full-west', label: '供給電源：西' },
  ].entries()) {
    rows.push(row(supply.venueId, supply.key, {
      ...panel,
      sourceVenueName: '文創大街',
      supplyLabel: supply.label,
      maxAvailablePower: '50A',
      notes: STANDARD_POWER_NOTES,
      sourceDocument: '松山文創園區【文創大街器材設備技術資料】_114.06.18.pdf',
      sourcePage: 1,
      sortOrder: (index % 2) + 1,
    }))
  }

  rows.push(row('coconut-entrance', 'coconut-entrance', {
    ...panel,
    sourceVenueName: '椰林大道+椰林口',
    supplyLabel: '椰林口',
    maxAvailablePower: '40A',
    notes: STANDARD_POWER_NOTES,
    sourceDocument: '松山文創園區【椰林大道+椰林口器材設備技術資料】.pdf',
    sourcePage: 1,
  }))

  rows.push(row('coconut-boulevard', 'coconut-boulevard', {
    ...panel,
    sourceVenueName: '椰林大道+椰林口',
    supplyLabel: '椰林大道',
    maxAvailablePower: '75A',
    notes: STANDARD_POWER_NOTES,
    sourceDocument: '松山文創園區【椰林大道+椰林口器材設備技術資料】.pdf',
    sourcePage: 1,
  }))

  for (const [index, amps] of [200, 75].entries()) {
    const number = index + 1
    rows.push(row('small-roundabout', `small-roundabout-${number}`, {
      ...panel,
      sourceVenueName: '辦公廳舍前庭(小圓環)',
      supplyLabel: `電源 ${number}`,
      maxAvailablePower: `${amps}A`,
      notes: STANDARD_POWER_NOTES,
      sourceDocument: '松山文創園區【辦公廳舍前庭器材設備技術資料】.pdf',
      sourcePage: 1,
      sortOrder: number,
    }))
  }

  rows.push(row('mens-bathhouse', 'mens-bathhouse-outlets', {
    sourceVenueName: '西向商業空間B2-男澡堂',
    equipmentType: 'outlet',
    equipmentName: '插座',
    supplyLabel: '獨立迴路插座',
    voltage: '110V / 220V',
    specification: '110V 獨立 4 迴路；220V 獨立 2 迴路',
    connector: '插座',
    notes: '場地提供 110V、220V 插座獨立迴路，自行接延長線使用，不可任意調整。',
    sourceDocument: '松山文創園區【西向商業空間B2設備器材技術資料】1126.pdf',
    sourcePage: 1,
  }))

  rows.push(row('inspection-room', 'inspection-room-outlets', {
    sourceVenueName: '檢查室',
    equipmentType: 'outlet',
    equipmentName: '插座',
    supplyLabel: '場地插座',
    specification: '數量及分布位置詳場地配置圖說',
    connector: '插座',
    notes: '應依照園區指導使用，不可任意拆裝、更動。原始文件未提供電壓與最大可用電力。',
    sourceDocument: '松山文創園區【檢查室設備器材技術資料】.pdf',
    sourcePage: 4,
  }))

  return rows
}

/** Replaces venue_power_supplies (rows are keyed by venue_id + source_key). */
export const venuePowerSuppliesSeeder: Seeder = {
  name: 'venue-power-supplies',
  description: '場地電源規格（venue_power_supplies，先清空再寫入）',
  async run(db: Database) {
    const now = new Date()
    const rows = powerSupplyRows().map((supply) => ({ ...supply, createdAt: now, updatedAt: now }))
    await db.transaction(async (tx) => {
      await tx.delete(venuePowerSupplies)
      await tx.insert(venuePowerSupplies).values(rows)
    })
    return `寫入 ${rows.length} 筆`
  },
}
