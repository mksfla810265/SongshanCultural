import { z } from 'zod'
import { vehicleRuleKeys } from '../utils/vehicle-progress'

const optionalString = z.preprocess(
  value => value ?? '',
  z.string(),
)

const licensePlateSchema = z.object({
  plateNumber: optionalString.default(''),
})

const vehicleRulesSchema = z.object({
  unloadingRouteHours: z.boolean().default(false),
  daytimeTemporaryZoneHours: z.boolean().default(false),
  advanceVehicleRegistration: z.boolean().default(false),
  temporaryVehicleChangeProcedure: z.boolean().default(false),
  vehicleWeightAndSpeedLimits: z.boolean().default(false),
  engineOffAndParkingLimit: z.boolean().default(false),
  violationPenalty: z.boolean().default(false),
  vehicleManagementGuidelines: z.boolean().default(false),
})

export const vehicleSchema = z.object({
  needsVehicleAccess: z.boolean({
    required_error: '請選擇是否需要車輛進出園區',
    invalid_type_error: '請選擇是否需要車輛進出園區',
  }),
  vehicleRules: vehicleRulesSchema.default({
    unloadingRouteHours: false,
    daytimeTemporaryZoneHours: false,
    advanceVehicleRegistration: false,
    temporaryVehicleChangeProcedure: false,
    vehicleWeightAndSpeedLimits: false,
    engineOffAndParkingLimit: false,
    violationPenalty: false,
    vehicleManagementGuidelines: false,
  }),
  responsiblePerson: optionalString.default(''),
  contactPhone: optionalString.default(''),
  licensePlates: z.array(licensePlateSchema).default([{ plateNumber: '' }]),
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

  if (!value.responsiblePerson.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: '\u8acb\u586b\u5beb\u8eca\u8f1b\u8ca0\u8cac\u4eba\u54e1',
      path: ['responsiblePerson'],
    })
  }

  if (!value.contactPhone.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: '\u8acb\u586b\u5beb\u806f\u7d61\u96fb\u8a71',
      path: ['contactPhone'],
    })
  }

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

  })
})

export type VehicleForm = z.infer<typeof vehicleSchema>
