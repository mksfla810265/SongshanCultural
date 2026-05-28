import { z } from 'zod'

export const contactSchema = z.object({
  name: z.string().min(1, '請輸入姓名'),
  phone: z.string().min(1, '請輸入聯絡電話'),
  lineId: z.string().optional(),
})

export const basicInfoSchema = z.object({
  organizationName: z.string().min(1, '請輸入申請單位'),
  activityName: z.string().min(1, '請輸入活動名稱'),
  venueIds: z.array(z.string()).min(1, '請選擇至少一個場地'),
  moveInDate: z.string().min(1, '請選擇活動進場時間'),
  moveOutDate: z.string().min(1, '請選擇活動撤場時間'),
  activityStartDate: z.string().min(1, '請選擇活動開始時間'),
  activityEndDate: z.string().min(1, '請選擇活動結束時間'),
  primaryContact: contactSchema,
  secondaryContact: contactSchema.partial().optional(),
  activityType: z.string().min(1, '請選擇活動類型'),
  admissionType: z.string().min(1, '請選擇入場方式'),
  activityDescription: z.string().min(1, '請輸入活動說明簡報'),
  unifiedBusinessNumber: z
    .string()
    .regex(/^\d{8}$/, '統一編號需為8位數字')
    .or(z.literal(''))
    .optional(),
})

export type BasicInfoForm = z.infer<typeof basicInfoSchema>
