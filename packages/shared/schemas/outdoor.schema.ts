import { z } from 'zod'

const optionalFileId = z.preprocess(
  value => value ?? '',
  z.string({ invalid_type_error: '檔案資料格式錯誤，請重新上傳' }),
)

export const outdoorSchema = z.object({
  hasOutdoorInstallations: z.enum(['yes', 'no', '']).default(''),
  outdoorDescriptionFileId: optionalFileId,
  outdoorCanvasIsBreathable: z.boolean().default(false),

  hasOutdoorTent: z.enum(['yes', 'no', '']).default(''),
  tentPermitScreenshotFileId: optionalFileId,
  tentPermitDocumentFileId: optionalFileId,

  heightOver2m: z.enum(['yes', 'no', '']).default(''),
  structuralSafetyCertFileId: optionalFileId,

  // 颱風配合
  typhoonCooperation: z.boolean().default(false),
}).superRefine((data, context) => {
  if (data.hasOutdoorInstallations === 'yes' && !data.outdoorDescriptionFileId) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: '請上傳戶外裝置意象說明',
      path: ['outdoorDescriptionFileId'],
    })
  }

  if (data.heightOver2m === 'yes' && !data.structuralSafetyCertFileId) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: '請上傳結構安全證明文件',
      path: ['structuralSafetyCertFileId'],
    })
  }
})

export type OutdoorForm = z.infer<typeof outdoorSchema>
