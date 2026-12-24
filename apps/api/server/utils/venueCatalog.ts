import { VENUES, venueIdAliases, normalizeVenueId } from '#shared/constants/venues'

/** Venue lookups for the API, on top of the shared venue list. */

const NAMES = new Map(VENUES.map((venue) => [venue.id, venue.name]))

/** Position of each venue in the list, for sorting. */
export const VENUE_IDS: readonly string[] = VENUES.map((venue) => venue.id)

/** The current id of a venue, from any id earlier versions stored. Unknown ids are returned as they are. */
export function canonicalVenueId(id: unknown): string {
  const value = typeof id === 'string' || typeof id === 'number' ? String(id).trim() : ''
  // Second form: a legacy underscore alias written with hyphens (cultural-street-full).
  return [value, value.replaceAll('-', '_')].map(normalizeVenueId).find((candidate) => NAMES.has(candidate)) ?? value
}

/** Canonical ids without blanks or repeats. */
export function normalizeVenueIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return []
  return [...new Set(ids.map(canonicalVenueId).filter(Boolean))]
}

export function venueName(id: string): string | null {
  return NAMES.get(canonicalVenueId(id)) ?? null
}

export { venueIdAliases }

interface UtilizationVenue {
  venueId: string
  venueName: string
  /** Venue ids whose bookings count as use of this venue. */
  sourceVenueIds: string[]
}

export interface UtilizationArea {
  areaId: string
  areaName: string
  venues: UtilizationVenue[]
}

/** Venues that are also booked as part of a larger one. */
const BOOKED_WITH: Record<string, string> = {
  'north-tobacco-factory-east': 'north-tobacco-factory',
  'north-tobacco-factory-west': 'north-tobacco-factory',
  'creative-street-east': 'creative-street-full',
  'creative-street-west': 'creative-street-full',
}

const REPORT_NAMES: Record<string, string> = {
  'small-roundabout': '辦公廳舍前庭(小圓環)',
}

const AREAS: [areaId: string, areaName: string, venueIds: string[]][] = [
  ['warehouse', '倉庫區', ['warehouse-1', 'warehouse-2', 'warehouse-3', 'warehouse-4', 'warehouse-5']],
  ['tobacco-factory', '製菸工廠區', [
    'multi-function-hall', 'south-tobacco-factory', 'north-tobacco-factory-east', 'north-tobacco-factory-west',
    'art-thought-space', 'art-different-space', 'art-alley-space', 'mens-bathhouse', 'kitchen',
  ]],
  ['office', '辦公廳舍區', ['creative-space', 'inspection-room']],
  ['outdoor', '戶外區域', [
    'creative-street-east', 'creative-street-west', 'coconut-entrance', 'coconut-boulevard',
    'small-roundabout', 'maple-boulevard', 'baroque-garden',
  ]],
  ['art-realm-space', '藝境空間', ['art-realm-space']],
  ['cultural-exchange-center', '文創交流中心', ['cultural-exchange-center']],
  ['office-courtyard', '辦公廳舍中庭', ['office-courtyard']],
  ['ecological-pond-boardwalk', '生態池木棧道', ['ecological-pond-boardwalk']],
  ['songyan-entrance', '松菸口', ['songyan-entrance']],
]

/** The areas of the venue utilisation report. */
export const UTILIZATION_AREAS: readonly UtilizationArea[] = AREAS.map(([areaId, areaName, venueIds]) => ({
  areaId,
  areaName,
  venues: venueIds.map((venueId) => ({
    venueId,
    venueName: REPORT_NAMES[venueId] ?? venueName(venueId) ?? venueId,
    sourceVenueIds: [...(BOOKED_WITH[venueId] ? [BOOKED_WITH[venueId]] : []), venueId],
  })),
}))
