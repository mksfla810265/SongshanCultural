import { z } from 'zod'
import { isHalfHourDateTime } from '../utils/inspection-progress'

const normalizedString = z.preprocess(
  value => value ?? '',
  z.string(),
)

const optionalTime = z.preprocess(
  value => value ?? '',
  z.string()
    .trim()
    .refine(
      value => !value || isHalfHourDateTime(value),
      '分鐘僅能選擇 00 或 30',
    ),
)

export function createInspectionSchema() {
  return z.object({
    venueHandoverTime: optionalTime, // 最早上午8時
    outdoorHandoverTime: optionalTime, // 有戶外裝置才需顯示
    equipmentPickupTime: optionalTime,
    powerConnectionTime: optionalTime, // 最早上午10時
    networkConnectionTime: optionalTime, // 最早上午10時
    adPublishTime: optionalTime, // 有付費宣傳版位才需顯示
    adPublishLocation: normalizedString,
    safetyInspectionTime: optionalTime, // 消防安全和動線檢核 約30分鐘
    networkDisconnectTime: optionalTime,
    powerDisconnectTime: optionalTime, // 不影響場燈和空調
    adUnpublishTime: optionalTime,
    adUnpublishLocation: normalizedString,
    equipmentReturnTime: optionalTime,
    venueReturnTime: optionalTime, // 最晚22時
  })
}

export const inspectionSchema = createInspectionSchema()

export type InspectionForm = z.infer<typeof inspectionSchema>
