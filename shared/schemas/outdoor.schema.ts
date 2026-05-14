import { z } from 'zod'

export const outdoorSchema = z.object({
  hasOutdoorInstallations: z.enum(['yes', 'no', '']).default(''),
  outdoorDescriptionFileId: z.string().optional(),
  outdoorCanvasIsBreathable: z.boolean().default(false),

  hasOutdoorTent: z.enum(['yes', 'no', '']).default(''),
  tentPermitScreenshotFileId: z.string().optional(),
  tentPermitDocumentFileId: z.string().optional(),

  heightOver2m: z.enum(['yes', 'no', '']).default(''),
  structuralSafetyCertFileId: z.string().optional(),

  // 颱風配合
  typhoonCooperation: z.boolean().default(false),
})

export type OutdoorForm = z.infer<typeof outdoorSchema>
