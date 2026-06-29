import { z } from 'zod'

const requiredFileId = z.preprocess(
  value => value ?? '',
  z.string().min(1, '請上傳活動流程文件'),
)

export const activityFlowSchema = z.object({
  flowFileId: requiredFileId,
  hasLargeItems: z.enum(['yes', 'no', '']).default(''),
  largeItemRouteExplained: z.boolean().default(false),
})

export type ActivityFlowForm = z.infer<typeof activityFlowSchema>
