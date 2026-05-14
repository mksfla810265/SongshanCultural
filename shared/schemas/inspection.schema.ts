import { z } from 'zod'

export const inspectionSchema = z.object({
  venueHandoverTime: z.string().optional(), // 最早上午8時
  outdoorHandoverTime: z.string().optional(), // 有戶外裝置才需顯示
  equipmentPickupTime: z.string().optional(),
  powerConnectionTime: z.string().optional(), // 最早上午10時
  networkConnectionTime: z.string().optional(), // 最早上午10時
  adPublishTime: z.string().optional(), // 有付費宣傳版位才需顯示
  adPublishLocation: z.string().optional(),
  safetyInspectionTime: z.string().optional(), // 消防安全和動線檢核 約30分鐘
  networkDisconnectTime: z.string().optional(),
  powerDisconnectTime: z.string().optional(), // 不影響場燈和空調
  adUnpublishTime: z.string().optional(),
  adUnpublishLocation: z.string().optional(),
  equipmentReturnTime: z.string().optional(),
  venueReturnTime: z.string().optional(), // 最晚22時
})

export type InspectionForm = z.infer<typeof inspectionSchema>
