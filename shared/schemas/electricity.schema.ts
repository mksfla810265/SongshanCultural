import { z } from 'zod'

export const electricitySchema = z.object({
  needsElectricity: z.boolean().default(false),

  electricianName: z.string().optional(),
  electricianPhone: z.string().optional(),
  electricianLicenseFileId: z.string().optional(),

  estimatedPowerAmps: z.number().optional(),
  maxBreakerSpec: z.string().optional(),
  phaseR: z.number().optional(),
  phaseS: z.number().optional(),
  phaseT: z.number().optional(),

  needs24Hour: z.boolean().default(false),
  has24HourBreaker: z.boolean().default(false),
  equipment24Hour: z.string().optional(),

  needsOutdoorPower: z.boolean().default(false),
  hasOutdoorBreakerAndRCD: z.boolean().default(false),
  outdoorEquipment: z.string().optional(),

  // 用途
  purposes: z.object({
    stageLighting: z.boolean().default(false),
    exhibitionLighting: z.boolean().default(false),
    exhibitPower: z.boolean().default(false),
    hairStyling: z.boolean().default(false),
    videoStreaming: z.boolean().default(false),
    catering: z.boolean().default(false),
    other: z.string().optional(),
  }),

  // 僅有1至3項電器（需經園區評估同意）
  smallEquipmentOnly: z.boolean().default(false),
  smallEquipmentList: z.array(z.object({
    name: z.string(),
    quantity: z.number(),
    powerSpec: z.string(),
    dimensions: z.string(),
    notes: z.string().optional(),
  })).optional(),

  // 用電規則確認
  cableFixedToWall: z.boolean().default(false),
})

export type ElectricityForm = z.infer<typeof electricitySchema>
