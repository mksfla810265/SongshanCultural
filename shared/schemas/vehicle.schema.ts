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
  licensePlates: z.array(z.object({
    plateNumber: z.string().trim(),
    name: z.string().trim(),
  })).default([]),
}).superRefine((data, ctx) => {
  if (!data.needsVehicleAccess) {
    return
  }

  data.licensePlates.forEach((item, index) => {
    if (!item.plateNumber || !item.name) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['licensePlates', index],
        message: '請填妥車牌與姓名',
      })
    }
  })
})

export type VehicleForm = z.infer<typeof vehicleSchema>
