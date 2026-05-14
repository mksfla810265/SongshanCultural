import type { Venue } from '../types'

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

/** Lookup venue by ID */
export function getVenueById(id: string): Venue | undefined {
  return VENUES.find((v) => v.id === id)
}

/** Lookup venue names by IDs */
export function getVenueNames(ids: string[]): string[] {
  return ids
    .map((id) => getVenueById(id)?.name)
    .filter((name): name is string => name !== undefined)
}
