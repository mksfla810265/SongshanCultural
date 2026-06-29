import { z } from 'zod'

export const personnelEntrySchema = z.object({
  name: z.string().trim().min(1, '請填寫姓名'),
  phone: z.string().trim().min(1, '請填寫聯絡電話'),
  responsibility: z.string().trim().min(1, '請填寫負責項目'),
})

export const personnelSchema = z.object({
  personnel: z.array(personnelEntrySchema).min(1, '請至少填寫一組人員資料'),
})

export type PersonnelEntry = z.infer<typeof personnelEntrySchema>
export type PersonnelForm = z.infer<typeof personnelSchema>
