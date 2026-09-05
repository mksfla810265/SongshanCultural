import { z } from 'zod'

const optionalFileId = z.preprocess((value) => value ?? '', z.string().optional())
const estimatedDailyAttendanceInput = z.union([
  z.number(),
  z.literal(''),
])

export const venueLayoutSchema = z.object({
  // 場地配置圖面
  floorPlanFileId: optionalFileId,
  elevationPlanFileId: optionalFileId,

  // 場地自我檢核（需活動單位全勾選）
  safetyChecklist: z.object({
    equipmentUnobstructed: z.boolean().default(false),
    coveredPartitionSmokeDetector: z.boolean().default(false),
    emergencyEquipmentConfigured: z.boolean().default(false),
    flameRetardantMaterials: z.boolean().default(false),
    escapeRoutesClear: z.boolean().default(false),
  }),

  // 入口意象
  hasEntranceDisplay: z.enum(['yes', 'no', '']),
  entranceDisplayFileId: optionalFileId,
  securitySensorAware: z.boolean().default(false),

  // 動線規劃
  hasQueuingPlan: z.enum(['yes', 'no', '']).default(''),
  estimatedDailyAttendance: estimatedDailyAttendanceInput,
  queuingPlanFileId: optionalFileId,
  queuingAwayFromWarehouse5: z.boolean().default(false),

  // 戶外市集（條件顯示）
  outdoorMarket: z.object({
    hasRainPlan: z.boolean().default(false),
    rainCancellationPolicy: z.string().optional(),
    cancellationAnnouncementLocation: z.string().optional(),
    queuingOverflow: z.boolean().default(false),
    volumeAware: z.boolean().default(false),
    waterPoolAware: z.boolean().default(false),
    nightCleanup: z.boolean().default(false),
    fireExtinguisher: z.boolean().default(false),
    stageAudience: z.boolean().default(false),
  }).optional(),
}).superRefine((data, context) => {
  if (data.hasQueuingPlan === 'yes') {
    if (data.estimatedDailyAttendance === '') {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['estimatedDailyAttendance'],
        message: '請填寫本次活動預估人次。',
      })
    } else if (!Number.isInteger(data.estimatedDailyAttendance)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['estimatedDailyAttendance'],
        message: '請輸入整數人次。',
      })
    } else if (data.estimatedDailyAttendance < 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['estimatedDailyAttendance'],
        message: '預估人次須至少為 1 人。',
      })
    } else if (data.estimatedDailyAttendance > 4_294_967_295) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['estimatedDailyAttendance'],
        message: '預估人次超出可填寫範圍。',
      })
    }
  }

  if (data.outdoorMarket?.hasRainPlan) {
    if (!data.outdoorMarket.rainCancellationPolicy?.trim()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['outdoorMarket', 'rainCancellationPolicy'],
        message: '請填寫雨天取消政策。',
      })
    }
    if (!data.outdoorMarket.cancellationAnnouncementLocation?.trim()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['outdoorMarket', 'cancellationAnnouncementLocation'],
        message: '請填寫取消公告發佈位置。',
      })
    }
  }
})

export type VenueLayoutForm = z.infer<typeof venueLayoutSchema>
