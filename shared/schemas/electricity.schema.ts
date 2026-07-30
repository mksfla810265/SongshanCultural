import { z } from 'zod'

const optionalNumber = z.preprocess(
  value => value === '' || value === null ? undefined : value,
  z.number().optional(),
)

const optionalString = z.preprocess(
  value => value == null ? '' : value,
  z.string().optional().default(''),
)

export const powerEstimateSchema = z.object({
  key: z.string(),
  venueId: z.string(),
  venueName: z.string(),
  period: z.string(),
  periodLabel: z.string(),
  startDate: optionalString,
  endDate: optionalString,
  estimatedPowerAmps: optionalNumber,
  maxBreakerSpec: optionalString,
  phaseR: optionalNumber,
  phaseS: optionalNumber,
  phaseT: optionalNumber,
})

export const electricitySchema = z.object({
  needsElectricity: z.boolean()
    .nullable()
    .refine(value => typeof value === 'boolean', '請選擇本活動是否有用電需求'),

  electricianName: optionalString,
  electricianPhone: optionalString,
  electricianLicenseFileId: optionalString,

  estimatedPowerAmps: optionalNumber,
  maxBreakerSpec: optionalString,
  phaseR: optionalNumber,
  phaseS: optionalNumber,
  phaseT: optionalNumber,
  powerEstimates: z.array(powerEstimateSchema).optional().default([]),

  needs24Hour: z.boolean().default(false),
  has24HourBreaker: z.boolean().default(false),
  equipment24Hour: optionalString,

  needsOutdoorPower: z.boolean().default(false),
  hasOutdoorBreakerAndRCD: z.boolean().default(false),
  outdoorEquipment: optionalString,

  purposes: z.object({
    stageLighting: z.boolean().default(false),
    exhibitionLighting: z.boolean().default(false),
    exhibitPower: z.boolean().default(false),
    hairStyling: z.boolean().default(false),
    videoStreaming: z.boolean().default(false),
    catering: z.boolean().default(false),
    other: optionalString,
  }),

  smallEquipmentOnly: z.boolean().default(false),
  smallEquipmentList: z.array(z.object({
    name: optionalString,
    quantity: optionalNumber,
    powerSpec: optionalString,
    dimensions: optionalString,
    notes: optionalString,
  })).optional().default([]),

  cableFixedToWall: z.boolean().default(false),
})

export type PowerEstimate = z.infer<typeof powerEstimateSchema>
export type ElectricityForm = z.infer<typeof electricitySchema>
