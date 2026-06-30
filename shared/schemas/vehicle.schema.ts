import { z } from 'zod'
import { vehicleRuleKeys } from '../utils/vehicle-progress'

const optionalString = z.preprocess(
  value => value ?? '',
  z.string(),
)

const licensePlateSchema = z.object({
  plateNumber: optionalString.default(''),
  name: optionalString.default(''),
})

const vehicleRulesSchema = z.object({
  weightLimit5Tons: z.boolean().default(false),
  parkingDirection: z.boolean().default(false),
  overflowParking: z.boolean().default(false),
  noSidewalkEntry: z.boolean().default(false),
  speedLimit20: z.boolean().default(false),
})

export const vehicleSchema = z.object({
  needsVehicleAccess: z.boolean().default(false),
  vehicleRules: vehicleRulesSchema.default({
    weightLimit5Tons: false,
    parkingDirection: false,
    overflowParking: false,
    noSidewalkEntry: false,
    speedLimit20: false,
  }),
  licensePlates: z.array(licensePlateSchema).default([{ plateNumber: '', name: '' }]),
}).superRefine((value, ctx) => {
  if (value.needsVehicleAccess !== true) return

  vehicleRuleKeys.forEach((key) => {
    if (value.vehicleRules?.[key] !== true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: '\u8acb\u52fe\u9078\u672c\u6b21\u6d3b\u52d5\u9700\u9075\u5b88\u7684\u8eca\u8f1b\u9032\u51fa\u898f\u5b9a',
        path: ['vehicleRules', key],
      })
    }
  })

  if (!value.licensePlates.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: '\u8acb\u81f3\u5c11\u586b\u5beb\u4e00\u7b46\u8eca\u724c\u8cc7\u6599',
      path: ['licensePlates'],
    })
    return
  }

  value.licensePlates.forEach((item, index) => {
    if (!item.plateNumber.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: '\u8acb\u586b\u5beb\u8eca\u724c\u865f\u78bc',
        path: ['licensePlates', index, 'plateNumber'],
      })
    }

    if (!item.name.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: '\u8acb\u586b\u5beb\u7533\u8acb\u4eba\u59d3\u540d',
        path: ['licensePlates', index, 'name'],
      })
    }
  })
})

export type VehicleForm = z.infer<typeof vehicleSchema>
