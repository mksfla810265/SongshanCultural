import { z } from 'zod'

const requiredFileId = z.preprocess(
  value => value ?? '',
  z.string().min(1, '請上傳保險單'),
)

export const insuranceSchema = z.object({
  policyFileId: requiredFileId,
  confirmedAmountAndLocation: z.boolean().refine(val => val === true, {
    message: '請勾選確認保險金額與地點',
  }),
})

export type InsuranceForm = z.infer<typeof insuranceSchema>
