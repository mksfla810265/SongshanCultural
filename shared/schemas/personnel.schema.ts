import { z } from 'zod'

export const personnelEntrySchema = z.object({
  name: z.string().min(1, '請輸入姓名'),
  phone: z.string().min(1, '請輸入手機號碼'),
  responsibility: z.string().min(1, '請輸入負責事務'),
})

export const personnelSchema = z.object({
  personnel: z.array(personnelEntrySchema).min(1, '請至少填寫一位負責人員'),
})

export type PersonnelEntry = z.infer<typeof personnelEntrySchema>
export type PersonnelForm = z.infer<typeof personnelSchema>
