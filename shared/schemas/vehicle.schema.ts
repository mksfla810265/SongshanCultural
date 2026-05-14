import { z } from 'zod'

export const vehicleSchema = z.object({
  needsVehicleAccess: z.boolean().default(false),

  // 車輛進場規範（全勾選）
  vehicleRules: z.object({
    weightLimit5Tons: z.boolean().default(false),
    parkingDirection: z.boolean().default(false),
    overflowParking: z.boolean().default(false),
    noSidewalkEntry: z.boolean().default(false),
    speedLimit20: z.boolean().default(false),
  }),

  // 車號（最晚進場3日前提供）
  licensePlates: z.array(z.string()).default([]),

  // 車輛進場時間
  vehicleEntryTime: z.enum(['10-20', '6-10-20-24', '']).default(''),
  vehicleMoveBefore10am: z.boolean().default(false),
})

export type VehicleForm = z.infer<typeof vehicleSchema>
