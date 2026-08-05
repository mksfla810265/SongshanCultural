import { z } from 'zod'

const optionalString = z.preprocess(
  value => value == null ? '' : value,
  z.string().optional().default(''),
)

const optionalNumber = z.preprocess(
  value => value === '' || value === null ? undefined : value,
  z.number().optional(),
)

export const fireProtectionSchema = z.object({
  activityName: optionalString,
  activityLocation: optionalString,

  evacuationPlanFileId: optionalString,
  fireExtinguisherPlacement: z.boolean().default(false),
  minFireExtinguishers: optionalNumber,
})

export type FireProtectionForm = z.infer<typeof fireProtectionSchema>
