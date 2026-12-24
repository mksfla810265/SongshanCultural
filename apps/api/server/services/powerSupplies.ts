import { and, asc, eq, inArray } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import type { Db } from '../utils/db'
import { groupBy } from '../utils/values'
import { canonicalVenueId, normalizeVenueIds, venueIdAliases, venueName } from '../utils/venueCatalog'
import { venueIdsOf, type Application } from './applicationForm'
import { basicInfoOf } from './applications'

/** The power supplies fixed in each venue, and the limits they put on an application. */

export type PowerSupply = typeof schema.venuePowerSupplies.$inferSelect

export const LARGE_CONNECTOR = '大美規快速接頭'

/** Venues with ordinary wall outlets that the supply table does not list. */
const WALL_OUTLET_VENUES = new Set(['男澡堂', '檢查室', '藝思空間', '藝異空間', '藝巷空間', '藝境空間', '文創交流中心'])

/** Every supply of the venues, in display order, keyed by canonical venue id. */
export async function suppliesByVenue(venueIds: readonly string[], db: Db = getDb()): Promise<Map<string, PowerSupply[]>> {
  if (venueIds.length === 0) return new Map()
  const rows = await db.select().from(schema.venuePowerSupplies)
    .where(inArray(schema.venuePowerSupplies.venueId, [...new Set(venueIds.flatMap(venueIdAliases))]))
    .orderBy(asc(schema.venuePowerSupplies.sortOrder), asc(schema.venuePowerSupplies.id))
  return groupBy(rows, (row) => canonicalVenueId(row.venueId))
}

/** The large-connector supplies of one venue: the ones with their own estimate and sign-off. */
export async function largeConnectorSupplies(venueId: string, db: Db = getDb()): Promise<PowerSupply[]> {
  return db.select().from(schema.venuePowerSupplies)
    .where(and(
      inArray(schema.venuePowerSupplies.venueId, venueIdAliases(venueId)),
      eq(schema.venuePowerSupplies.connector, LARGE_CONNECTOR),
    ))
    .orderBy(asc(schema.venuePowerSupplies.sortOrder), asc(schema.venuePowerSupplies.id))
}

export function hasLargeConnector(supplies: readonly PowerSupply[]): boolean {
  return supplies.some((supply) => supply.connector?.trim() === LARGE_CONNECTOR)
}

export function hasWallOutlet(venueId: string, supplies: readonly PowerSupply[]): boolean {
  return supplies.some((supply) => supply.equipmentType === 'outlet' || supply.connector?.trim() === '壁插')
    || WALL_OUTLET_VENUES.has(venueName(venueId) ?? venueId)
}

/** The supply an estimate is for; estimates from before supplies were listed name none. */
export function estimateSourceKey(estimate: { sourceKey?: unknown }, supplies: readonly PowerSupply[]): string | null {
  if (estimate.sourceKey) return String(estimate.sourceKey)
  return supplies.length === 1 ? supplies[0]!.sourceKey : null
}

/** The amps a supply can deliver, read from its description ("75 A"). */
export function maxAmps(supply: PowerSupply): number | null {
  const match = /(\d+(?:\.\d+)?)\s*A/i.exec((supply.maxAvailablePower ?? '').replaceAll(',', ''))
  return match ? Number(match[1]) : null
}

export function supplyPayload(supply: PowerSupply) {
  return {
    id: String(supply.id),
    sourceKey: supply.sourceKey,
    type: supply.equipmentType,
    equipmentName: supply.equipmentName,
    supplyLabel: supply.supplyLabel,
    voltage: supply.voltage,
    specification: supply.specification,
    maxAvailablePower: supply.maxAvailablePower,
    connector: supply.connector,
    dimensions: supply.dimensions,
    notes: supply.notes,
    sourceVenueName: supply.sourceVenueName,
    sourceDocument: supply.sourceDocument,
    sourcePage: supply.sourcePage,
  }
}

/** The power supplies of every venue an application asks for. */
export async function venuePowerSuppliesPayload(application: Application) {
  const venueIds = normalizeVenueIds(venueIdsOf(await basicInfoOf(application.id)))
  const supplies = await suppliesByVenue(venueIds)
  return {
    venues: venueIds.map((venueId) => {
      const available = supplies.get(venueId) ?? []
      return {
        venueId,
        venueName: venueName(venueId) ?? venueId,
        hasPowerSupplies: available.length > 0,
        hasLargeAmericanQuickConnector: hasLargeConnector(available),
        hasWallOutlet: hasWallOutlet(venueId, available),
        supplies: available.map(supplyPayload),
      }
    }),
  }
}
