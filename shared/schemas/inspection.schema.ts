import { z } from 'zod'
import { isHalfHourDateTime } from '../utils/inspection-progress'

const normalizedString = z.preprocess(
  value => value ?? '',
  z.string(),
)

const requiredTime = z.preprocess(
  value => value ?? '',
  z.string()
    .trim()
    .min(1, '請填寫時間')
    .refine(
      value => !value || isHalfHourDateTime(value),
      '分鐘僅能選擇 00 或 30',
    ),
)

export interface InspectionSchemaOptions {
  requiresOutdoorHandover?: boolean
  requiresAdSchedule?: boolean
}

export function createInspectionSchema(options: InspectionSchemaOptions = {}) {
  return z.object({
    venueHandoverTime: requiredTime, // 最早上午8時
    outdoorHandoverTime: normalizedString, // 有戶外裝置才需顯示
    equipmentPickupTime: requiredTime,
    powerConnectionTime: requiredTime, // 最早上午10時
    networkConnectionTime: requiredTime, // 最早上午10時
    adPublishTime: normalizedString, // 有付費宣傳版位才需顯示
    adPublishLocation: normalizedString,
    safetyInspectionTime: requiredTime, // 消防安全和動線檢核 約30分鐘
    networkDisconnectTime: requiredTime,
    powerDisconnectTime: requiredTime, // 不影響場燈和空調
    adUnpublishTime: normalizedString,
    adUnpublishLocation: normalizedString,
    equipmentReturnTime: requiredTime,
    venueReturnTime: requiredTime, // 最晚22時
  }).superRefine((data, context) => {
    if (options.requiresOutdoorHandover) {
      if (!data.outdoorHandoverTime.trim()) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['outdoorHandoverTime'],
          message: '請填寫戶外裝置位置點交時間',
        })
      } else if (!isHalfHourDateTime(data.outdoorHandoverTime)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['outdoorHandoverTime'],
          message: '分鐘僅能選擇 00 或 30',
        })
      }
    }

    if (options.requiresAdSchedule) {
      if (!data.adPublishTime.trim()) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['adPublishTime'],
          message: '請填寫上刊時間',
        })
      } else if (!isHalfHourDateTime(data.adPublishTime)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['adPublishTime'],
          message: '分鐘僅能選擇 00 或 30',
        })
      }

      if (!data.adUnpublishTime.trim()) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['adUnpublishTime'],
          message: '請填寫下刊時間',
        })
      } else if (!isHalfHourDateTime(data.adUnpublishTime)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['adUnpublishTime'],
          message: '分鐘僅能選擇 00 或 30',
        })
      }
    }
  })
}

export const inspectionSchema = createInspectionSchema()

export type InspectionForm = z.infer<typeof inspectionSchema>
