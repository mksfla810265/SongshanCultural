import { z } from 'zod'

export const promotionSchema = z.object({
  activityName: z.string().optional(), // 系統自動顯示
  activitySummary: z.string().max(150, '簡介限150字以內').optional(),
  activityFullDescription: z.string().optional(),

  // 活動資訊（部分系統自動帶入）
  activityDateDisplay: z.string().optional(),
  activityTimeDisplay: z.string().optional(),
  activityLocationDisplay: z.string().optional(),

  // 票務資訊
  ticketInfo: z.string().optional(),

  // 注意事項
  specialNotes: z.string().optional(),

  // 客服資訊
  customerServicePhone: z.string().optional(),
  customerServiceHours: z.string().optional(),

  // 相關網站
  relatedWebsites: z.string().optional(),

  // 圖片
  listThumbnailFileId: z.string().optional(), // 390*270, max 200kb
  coverImageFileId: z.string().optional(), // 1100*600, max 500kb
  kioskImageFileId: z.string().optional(), // 1080*1800, max 3MB

  // 官網Banner（不一定需提供）
  bannerDesktopFileId: z.string().optional(), // 1400*550, max 500kb
  bannerMobileFileId: z.string().optional(), // 600*700, max 300kb

  // 影片
  videoFileId: z.string().optional(),
  promotionStartDate: z.string().optional(),
  promotionEndDate: z.string().optional(),
})

export type PromotionForm = z.infer<typeof promotionSchema>
