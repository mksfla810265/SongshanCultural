import { z } from 'zod'

export const insuranceSchema = z.object({
  policyFileId: z.string().min(1, '請上傳保險單正本電子檔'),
  confirmedAmountAndLocation: z.boolean().refine(val => val === true, {
    message: '請確認保險金額和地點',
  }),
})

export type InsuranceForm = z.infer<typeof insuranceSchema>
