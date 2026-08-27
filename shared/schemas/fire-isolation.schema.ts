import { z } from 'zod'
import { isAvailableFireIsolationDateTime } from '../utils/fire-isolation-progress'

const isolationPeriodSchema = z.object({
  startTime: z.string().default(''),
  endTime: z.string().default(''),
})

const isolationScheduleSchema = z.object({
  venueId: z.string().min(1, '缺少場地資訊'),
  venueName: z.string().optional(),
  periods: z.array(isolationPeriodSchema).default([]),
})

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

  isolationSchedules: z.array(isolationScheduleSchema).default([]),

  // 舊案件的單一時段欄位，讀取時會轉入第一個場地。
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

  if (data.isolationSchedules.length === 0) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['isolationSchedules'],
      message: '請為每個租用場地填寫消防隔離時段',
    })
  }

  const seenVenueIds = new Set<string>()
  data.isolationSchedules.forEach((schedule, scheduleIndex) => {
    if (seenVenueIds.has(schedule.venueId)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['isolationSchedules', scheduleIndex, 'venueId'],
        message: '同一場地不可重複填寫',
      })
    }
    seenVenueIds.add(schedule.venueId)

    if (schedule.periods.length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['isolationSchedules', scheduleIndex, 'periods'],
        message: '請至少新增一段隔離時間',
      })
    }

    schedule.periods.forEach((period, periodIndex) => {
      const startPath = ['isolationSchedules', scheduleIndex, 'periods', periodIndex, 'startTime']
      const endPath = ['isolationSchedules', scheduleIndex, 'periods', periodIndex, 'endTime']
      const startDate = period.startTime.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? ''
      const endDate = period.endTime.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? ''

      if (!period.startTime.trim()) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: startPath, message: '請完整填寫此隔離時段' })
      } else if (!isAvailableFireIsolationDateTime(period.startTime)) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: startPath, message: '消防隔離服務時間限每日 07:00 至 23:00' })
      }

      if (!period.endTime.trim()) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: endPath, message: '請完整填寫此隔離時段' })
      } else if (!isAvailableFireIsolationDateTime(period.endTime)) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: endPath, message: '消防隔離服務時間限每日 07:00 至 23:00' })
      } else if (period.startTime && period.endTime <= period.startTime) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: endPath, message: '隔離結束時間必須晚於開始時間' })
      } else if (startDate && endDate && startDate !== endDate) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: endPath, message: '隔離開始與結束時間必須為同一天' })
      }

    })

    const completedPeriods = schedule.periods
      .map((period, periodIndex) => ({ ...period, periodIndex }))
      .filter(period => period.startTime && period.endTime)
      .sort((first, second) => first.startTime.localeCompare(second.startTime))

    completedPeriods.forEach((period, index) => {
      const overlapsPreviousPeriod = completedPeriods
        .slice(0, index)
        .some(previous => period.startTime < previous.endTime)
      if (overlapsPreviousPeriod) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['isolationSchedules', scheduleIndex, 'periods', period.periodIndex, 'startTime'],
          message: '同一場地的隔離時段不可重疊',
        })
      }
    })
  })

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
