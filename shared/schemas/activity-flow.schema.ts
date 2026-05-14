import { z } from 'zod'

export const activityFlowSchema = z.object({
  flowFileId: z.string().min(1, '請上傳活動和施工流程檔案'),
  hasLargeItems: z.enum(['yes', 'no', '']).default(''),
  largeItemRouteExplained: z.boolean().default(false),
  needsNightEntry: z.enum(['yes', 'no', '']).default(''),
  nightEntryACAware: z.boolean().default(false),
})

export type ActivityFlowForm = z.infer<typeof activityFlowSchema>
