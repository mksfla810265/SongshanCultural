import { businessVerifySeeder } from './business-verify.ts'
import type { Seeder } from './seeder.ts'
import { usersSeeder } from './users.ts'
import { venueEquipmentSeeder } from './venue-equipment.ts'
import { venuePowerSuppliesSeeder } from './venue-power-supplies.ts'

export type { Seeder } from './seeder.ts'

export const SEEDERS: Seeder[] = [
  usersSeeder,
  venueEquipmentSeeder,
  venuePowerSuppliesSeeder,
  businessVerifySeeder,
]

/** What runs when no name is given; the Laravel DatabaseSeeder's list. */
export const DEFAULT_SEEDERS = ['users', 'venue-equipment', 'venue-power-supplies']
