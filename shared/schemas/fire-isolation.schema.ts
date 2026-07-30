import { z } from 'zod'
import { isAvailableFireIsolationDateTime } from '../utils/fire-isolation-progress'

export const fireIsolationSchema = z.object({
  needsFireIsolation: z.boolean()
    .nullable()
    .refine(value => typeof value === 'boolean', '請選擇是否需要消防隔離'),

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
}).superRefine((data, context) => {
  if (data.needsFireIsolation !== true) return

  if (!data.siteManager?.name?.trim()) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['siteManager', 'name'],
      message: '請輸入姓名',
    })
  }

  if (!data.siteManager?.phone?.trim()) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['siteManager', 'phone'],
      message: '請輸入手機號碼',
    })
  }

  if (!data.isolationStartTime?.trim()) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['isolationStartTime'],
      message: '請選擇隔離開始時間',
    })
  } else if (!isAvailableFireIsolationDateTime(data.isolationStartTime)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['isolationStartTime'],
      message: '消防隔離服務時間限每日 07:00 至 23:00',
    })
  }

  if (!data.isolationEndTime?.trim()) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['isolationEndTime'],
      message: '請選擇隔離結束時間',
    })
  } else if (!isAvailableFireIsolationDateTime(data.isolationEndTime)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['isolationEndTime'],
      message: '消防隔離服務時間限每日 07:00 至 23:00',
    })
  }

  if (data.hasWoodwork !== 'yes' && data.hasWoodwork !== 'no') {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['hasWoodwork'],
      message: '請選擇是否有木作施工',
    })
  }

  if (data.hasWoodwork === 'yes' && data.woodworkFloorProtection !== true) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['woodworkFloorProtection'],
      message: '請確認木作施工期間的地面保護措施',
    })
  }

  if (data.hasSmokeEffects !== 'yes' && data.hasSmokeEffects !== 'no') {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['hasSmokeEffects'],
      message: '請選擇是否使用特效煙霧',
    })
  }

  if (data.hasSmokeEffects === 'yes' && data.smokeEffectFireExtinguisher !== true) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['smokeEffectFireExtinguisher'],
      message: '請確認現場將備妥滅火器',
    })
  }

  if (data.safetyResponsibility !== true) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['safetyResponsibility'],
      message: '請確認消防隔離期間的安全責任',
    })
  }
})

export type FireIsolationForm = z.infer<typeof fireIsolationSchema>
