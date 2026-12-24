// With the extension so it also resolves under NodeNext (@vms/core imports this file).
import type { Venue } from '../types/index.js'

export const VENUES: Venue[] = [
  // ── Indoor Venues ──────────────────────────────────────────────
  {
    id: 'warehouse-1',
    name: '一號倉庫',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: true,
    hasAirConditioning: true,
    maxFireExtinguishers: 6,
  },
  {
    id: 'warehouse-2',
    name: '二號倉庫',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: true,
    hasAirConditioning: true,
    maxFireExtinguishers: 6,
  },
  {
    id: 'warehouse-3',
    name: '三號倉庫',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: true,
    hasAirConditioning: true,
    maxFireExtinguishers: 6,
  },
  {
    id: 'warehouse-4',
    name: '四號倉庫',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: true,
    hasAirConditioning: true,
    maxFireExtinguishers: 6,
  },
  {
    id: 'warehouse-5',
    name: '五號倉庫',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: true,
    hasAirConditioning: true,
    maxFireExtinguishers: 6,
  },
  {
    id: 'multi-function-hall',
    name: '多功能展演廳',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: true,
    hasAirConditioning: true,
    maxFireExtinguishers: 10,
  },
  {
    id: 'north-tobacco-factory',
    name: '北向製菸工廠',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: true,
    hasAirConditioning: true,
    maxFireExtinguishers: 12,
  },
  {
    id: 'north-tobacco-factory-east',
    name: '北向製菸工廠(東)',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: true,
    hasAirConditioning: true,
    maxFireExtinguishers: 12,
  },
  {
    id: 'north-tobacco-factory-west',
    name: '北向製菸工廠(西)',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: true,
    hasAirConditioning: true,
    maxFireExtinguishers: 12,
  },
  {
    id: 'south-tobacco-factory',
    name: '南向製菸工廠',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: true,
    hasAirConditioning: true,
    maxFireExtinguishers: 12,
  },
  {
    id: 'creative-space',
    name: '創意空間',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: false,
    hasAirConditioning: true,
    maxFireExtinguishers: 4,
  },
  {
    id: 'mens-bathhouse',
    name: '男澡堂',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 2,
  },
  {
    id: 'kitchen',
    name: '炊事場',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 4,
  },
  {
    id: 'art-alley-space',
    name: '藝巷空間',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 2,
  },
  {
    id: 'art-different-space',
    name: '藝異空間',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 2,
  },
  {
    id: 'art-thought-space',
    name: '藝思空間',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 2,
  },
  {
    id: 'art-realm-space',
    name: '藝境空間',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 1,
  },
  {
    id: 'cultural-exchange-center',
    name: '文創交流中心',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 2,
  },
  {
    id: 'inspection-room',
    name: '檢查室',
    category: 'indoor',
    hasFireProtection: true,
    hasTrackLighting: false,
    hasAirConditioning: true,
    maxFireExtinguishers: 2,
  },

  // ── Outdoor Venues ─────────────────────────────────────────────
  {
    id: 'baroque-garden',
    name: '巴洛克花園',
    category: 'outdoor',
    hasFireProtection: false,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 4,
  },
  {
    id: 'creative-street-full',
    name: '文創大街(全)',
    category: 'outdoor',
    hasFireProtection: false,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 6,
  },
  {
    id: 'creative-street-east',
    name: '文創大街(東側)',
    category: 'outdoor',
    hasFireProtection: false,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 3,
  },
  {
    id: 'creative-street-west',
    name: '文創大街(西側)',
    category: 'outdoor',
    hasFireProtection: false,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 3,
  },
  {
    id: 'coconut-boulevard',
    name: '椰林大道',
    category: 'outdoor',
    hasFireProtection: false,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 4,
  },
  {
    id: 'coconut-entrance',
    name: '椰林口',
    category: 'outdoor',
    hasFireProtection: false,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 2,
  },
  {
    id: 'office-courtyard',
    name: '辦公廳舍中庭',
    category: 'outdoor',
    hasFireProtection: false,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 2,
  },
  {
    id: 'ecological-pond-boardwalk',
    name: '生態池木棧道',
    category: 'outdoor',
    hasFireProtection: false,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 2,
  },
  {
    id: 'maple-boulevard',
    name: '楓香大道',
    category: 'outdoor',
    hasFireProtection: false,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 4,
  },
  {
    id: 'small-roundabout',
    name: '小圓環',
    category: 'outdoor',
    hasFireProtection: false,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 2,
  },
  {
    id: 'songyan-entrance',
    name: '松菸口',
    category: 'outdoor',
    hasFireProtection: false,
    hasTrackLighting: false,
    hasAirConditioning: false,
    maxFireExtinguishers: 2,
  },
]

/** Indoor venues only */
export const INDOOR_VENUES = VENUES.filter((v) => v.category === 'indoor')

/** Outdoor venues only */
export const OUTDOOR_VENUES = VENUES.filter((v) => v.category === 'outdoor')

/** Venue IDs written by earlier frontend and backend versions. */
export const VENUE_ID_ALIASES: Record<string, string> = {
  warehouse_1: 'warehouse-1',
  warehouse_2: 'warehouse-2',
  warehouse_3: 'warehouse-3',
  warehouse_4: 'warehouse-4',
  warehouse_5: 'warehouse-5',
  multi_function_hall: 'multi-function-hall',
  north_tobacco_factory: 'north-tobacco-factory',
  north_tobacco_factory_east: 'north-tobacco-factory-east',
  north_tobacco_factory_west: 'north-tobacco-factory-west',
  south_tobacco_factory: 'south-tobacco-factory',
  creative_space: 'creative-space',
  male_bathhouse: 'mens-bathhouse',
  'male-bathhouse': 'mens-bathhouse',
  mens_bathhouse: 'mens-bathhouse',
  art_alley: 'art-alley-space',
  'art-alley': 'art-alley-space',
  art_different: 'art-different-space',
  'art-different': 'art-different-space',
  art_thought: 'art-thought-space',
  'art-thought': 'art-thought-space',
  art_realm_space: 'art-realm-space',
  'art-realm': 'art-realm-space',
  art_realm: 'art-realm-space',
  藝境空間: 'art-realm-space',
  cultural_exchange_center: 'cultural-exchange-center',
  文創交流中心: 'cultural-exchange-center',
  inspection_room: 'inspection-room',
  baroque_garden: 'baroque-garden',
  cultural_street_full: 'creative-street-full',
  cultural_street_east: 'creative-street-east',
  cultural_street_west: 'creative-street-west',
  coconut_avenue: 'coconut-boulevard',
  coconut_entrance: 'coconut-entrance',
  office_courtyard: 'office-courtyard',
  辦公廳舍中庭: 'office-courtyard',
  ecological_pond_boardwalk: 'ecological-pond-boardwalk',
  生態池木棧道: 'ecological-pond-boardwalk',
  maple_avenue: 'maple-boulevard',
  small_circle: 'small-roundabout',
  'small-circle': 'small-roundabout',
  songshan_entrance: 'songyan-entrance',
  'songshan-entrance': 'songyan-entrance',
}

/** Convert legacy IDs to the canonical IDs used by VENUES. */
export function normalizeVenueId(id: string): string {
  const value = id.trim()
  const aliasedId = VENUE_ID_ALIASES[value]
  if (aliasedId) return aliasedId

  const hyphenatedId = value.replaceAll('_', '-')
  return VENUES.some(venue => venue.id === hyphenatedId) ? hyphenatedId : value
}

/**
 * Every ID a venue may be stored under: the canonical ID, its underscore
 * form and its legacy aliases. Records written by earlier versions still
 * carry those, so lookups by venue match any of them. Same result as
 * VenueCatalog::aliasesFor() in the Laravel backend.
 */
export function venueIdAliases(id: string): string[] {
  const value = id.trim()
  // Also accepts a legacy underscore alias written with hyphens
  // (cultural-street-full), as the Laravel backend does.
  const canonical = [value, value.replaceAll('-', '_')]
    .map(normalizeVenueId)
    .find(candidate => VENUES.some(venue => venue.id === candidate)) ?? value
  const aliases = [value, canonical, canonical.replaceAll('-', '_')]
  for (const [alias, target] of Object.entries(VENUE_ID_ALIASES)) {
    if (target === canonical) aliases.push(alias, alias.replaceAll('_', '-'))
  }
  return [...new Set(aliases.filter(Boolean))]
}

/** Lookup venue by ID */
export function getVenueById(id: string): Venue | undefined {
  const venueId = normalizeVenueId(id)
  return VENUES.find((v) => v.id === venueId)
}

/** Lookup venue names by IDs */
export function getVenueNames(ids: string[]): string[] {
  return ids
    .map((id) => getVenueById(id)?.name)
    .filter((name): name is string => name !== undefined)
}
