import { z } from 'zod'

const optionalFileId = z.preprocess((value) => value ?? '', z.string().optional())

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
