import { z } from 'zod'

const fireTeamMemberSchema = z.object({
  name: z.string().min(1, '請輸入姓名'),
  phone: z.string().min(1, '請輸入手機號碼'),
})

export const fireProtectionSchema = z.object({
  // 基本消防資訊（系統自動帶入）
  activityName: z.string().optional(),
  activityLocation: z.string().optional(),
  maxCapacity: z.number().min(1, '請輸入容留人數上限'),
  constructionCompany: z.string().optional(),

  // 消防編組人員（皆需不同人）
  commander: fireTeamMemberSchema,
  viceCommander: fireTeamMemberSchema,
  reporterLeader: fireTeamMemberSchema,
  firefighterLeader: fireTeamMemberSchema,
  guideLeader: fireTeamMemberSchema,
  emergencyContact: fireTeamMemberSchema,
  hardwareManager: fireTeamMemberSchema,

  // 避難動線和消防配置圖
  evacuationPlanFileId: z.string().optional(),
  fireExtinguisherPlacement: z.boolean().refine(val => val === true, {
    message: '請確認每個隔間都需要放滅火器',
  }),
  minFireExtinguishers: z.number().optional(),

  // 通報、滅火、引導人員配置圖
  personnelDeploymentFileId: z.string().optional(),
  guideTeamConfirm: z.boolean().default(false),
})

export type FireProtectionForm = z.infer<typeof fireProtectionSchema>
