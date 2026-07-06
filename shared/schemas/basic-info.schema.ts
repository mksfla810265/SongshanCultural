import { z } from 'zod'

export const contactSchema = z.object({
  name: z.string().min(1, '請輸入姓名'),
  phone: z.string().min(1, '請輸入聯絡電話'),
})

export const backupContactSchema = z.object({
  name: z.string().optional().default(''),
  phone: z.string().optional().default(''),
}).superRefine((value, ctx) => {
  if ((value.name && !value.phone) || (!value.name && value.phone)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: '備援聯絡人與電話需成組填寫',
      path: value.name ? ['phone'] : ['name'],
    })
  }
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
  primaryContact: z.object({
    name: z.string().optional().default(''),
    phone: z.string().optional().default(''),
  }).optional().default({ name: '', phone: '' }),
  companyPhone: z.string().optional().default(''),
  secondaryContacts: z.array(backupContactSchema).optional().default([]),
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

