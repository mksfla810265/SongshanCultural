import { z } from 'zod'

export const activityFlowSchema = z.object({
  flowFileId: z.string().min(1, '請上傳活動流程或搬運流程文件'),
  hasLargeItems: z.enum(['yes', 'no', '']).default(''),
  largeItemRouteExplained: z.boolean().default(false),
})

export type ActivityFlowForm = z.infer<typeof activityFlowSchema>
