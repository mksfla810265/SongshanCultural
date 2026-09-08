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
  sourceKey: z.string().nullable().optional(),
  venueId: z.string(),
  venueName: z.string(),
  breakerAmps: z.preprocess(value => value === '' || value == null ? null : value, z.number().finite().nonnegative().nullable().optional()),
  phaseR: z.preprocess(value => value === '' || value == null ? null : value, z.number().finite().nonnegative().nullable().optional()),
  phaseS: z.preprocess(value => value === '' || value == null ? null : value, z.number().finite().nonnegative().nullable().optional()),
  phaseT: z.preprocess(value => value === '' || value == null ? null : value, z.number().finite().nonnegative().nullable().optional()),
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

  needs24Hour: z.boolean().nullable(),
  has24HourBreaker: z.boolean().default(false),
  equipment24Hour: optionalString,

  needsOutdoorPower: z.boolean().nullable(),
  hasOutdoorBreakerAndRCD: z.boolean().default(false),
  outdoorEquipment: optionalString,

  smallEquipmentOnly: z.boolean().nullable(),
  smallEquipmentList: z.array(z.object({
    name: optionalString,
    quantity: optionalNumber,
    wattage: optionalNumber,
    voltage: optionalNumber,
    notes: optionalString,
  })).optional().default([]),

}).superRefine((data, context) => {
  if (data.needsElectricity !== true) return

  if (typeof data.needs24Hour !== 'boolean') {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['needs24Hour'],
      message: '請選擇是否需要 24 小時用電',
    })
  }

  if (typeof data.needsOutdoorPower !== 'boolean') {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['needsOutdoorPower'],
      message: '請選擇是否需要戶外用電',
    })
  }

})

export type PowerEstimate = z.infer<typeof powerEstimateSchema>
export type ElectricityForm = z.infer<typeof electricitySchema>
