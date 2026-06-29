import { z } from 'zod'

const optionalFileId = z.preprocess((value) => value ?? '', z.string().optional())

export const venueLayoutSchema = z.object({
  // 場地配置圖面
  floorPlanFileId: optionalFileId,
  elevationPlanFileId: optionalFileId,

  // 安全檢核項目（需活動單位全勾選）
  safetyChecklist: z.object({
    fireExtinguisherClear: z.boolean().default(false),
    mechanicalRoomClear: z.boolean().default(false),
    acSwitchAccessible: z.boolean().default(false),
    corridorWidth: z.boolean().default(false),
    emergencyExitWidth: z.boolean().default(false),
    emergencyLighting: z.boolean().default(false),
    smokeDetectorClearance: z.boolean().default(false),
    stageHeightLimit: z.boolean().default(false),
  }),

  // 入口意象
  hasEntranceDisplay: z.enum(['yes', 'no', '']),
  entranceDisplayFileId: optionalFileId,
  securitySensorAware: z.boolean().default(false),

  // 動線規劃
  hasQueuingPlan: z.enum(['yes', 'no', '']).default(''),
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
})

export type VenueLayoutForm = z.infer<typeof venueLayoutSchema>
