import { z } from 'zod'

const optionalString = z.preprocess(
  value => value == null ? '' : value,
  z.string().optional().default(''),
)

const optionalNumber = z.preprocess(
  value => value === '' || value === null ? undefined : value,
  z.number().optional(),
)

const fireTeamMemberSchema = z.object({
  name: optionalString,
  phone: optionalString,
})

export const fireProtectionSchema = z.object({
  activityName: optionalString,
  activityLocation: optionalString,
  maxCapacity: optionalNumber,
  constructionCompany: optionalString,

  commander: fireTeamMemberSchema,
  viceCommander: fireTeamMemberSchema,
  reporterLeader: fireTeamMemberSchema,
  firefighterLeader: fireTeamMemberSchema,
  guideLeader: fireTeamMemberSchema,
  emergencyContact: fireTeamMemberSchema,
  hardwareManager: fireTeamMemberSchema,

  evacuationPlanFileId: optionalString,
  fireExtinguisherPlacement: z.boolean().default(false),
  minFireExtinguishers: optionalNumber,

  personnelDeploymentFileId: optionalString,
  guideTeamConfirm: z.boolean().default(false),
})

export type FireProtectionForm = z.infer<typeof fireProtectionSchema>
