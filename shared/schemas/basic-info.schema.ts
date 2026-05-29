import { z } from 'zod'

export const contactSchema = z.object({
  name: z.string().min(1, '請輸入姓名'),
  phone: z.string().min(1, '請輸入聯絡電話'),
  lineId: z.string().min(1, '請輸入 LINE ID'),
})

export const basicInfoSchema = z.object({
  organizationName: z.string().min(1, '請輸入申請單位'),
  activityName: z.string().min(1, '請輸入活動名稱'),
  venueIds: z.array(z.string()).min(1, '請至少選擇一個租用場地'),
  moveInStartDate: z.string().min(1, '請選擇進場起日'),
  moveInEndDate: z.string().min(1, '請選擇進場訖日'),
  activityStartDate: z.string().min(1, '請選擇活動起日'),
  activityEndDate: z.string().min(1, '請選擇活動訖日'),
  moveOutStartDate: z.string().min(1, '請選擇撤場起日'),
  moveOutEndDate: z.string().min(1, '請選擇撤場訖日'),
  primaryContact: contactSchema,
  secondaryContact: contactSchema.partial().optional(),
  activityType: z.string().min(1, '請選擇活動類型'),
  admissionType: z.string().min(1, '請選擇入場方式'),
  activityDescription: z.string().min(1, '請輸入活動說明'),
  unifiedBusinessNumber: z
    .string()
    .regex(/^\d{8}$/, '統一編號需為 8 位數字')
    .or(z.literal(''))
    .optional(),
})

export type BasicInfoForm = z.infer<typeof basicInfoSchema>

