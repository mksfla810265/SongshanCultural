import { z } from 'zod'

export const fireIsolationSchema = z.object({
  needsFireIsolation: z.boolean().default(false),

  activityName: z.string().optional(),
  activityLocation: z.string().optional(),

  siteManager: z.object({
    name: z.string().min(1, '請輸入姓名'),
    phone: z.string().min(1, '請輸入手機號碼'),
  }).optional(),

  isolationStartTime: z.string().optional(),
  isolationEndTime: z.string().optional(),

  // 需啟動消防隔離的原因
  reasons: z.object({
    dustAndConstruction: z.boolean().default(false),
    smokeAndFlash: z.boolean().default(false),
    other: z.string().optional(),
  }),

  // 木作施工
  hasWoodwork: z.enum(['yes', 'no', '']).default(''),
  woodworkFloorProtection: z.boolean().default(false),

  // 特效煙霧
  hasSmokeEffects: z.enum(['yes', 'no', '']).default(''),
  smokeEffectFireExtinguisher: z.boolean().default(false),

  // 隔離期間責任確認
  safetyResponsibility: z.boolean().default(false),
})

export type FireIsolationForm = z.infer<typeof fireIsolationSchema>
