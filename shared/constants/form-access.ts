export interface FormAccessBlockDefinition {
  key: string
  label: string
  description?: string
}

export interface FormAccessPageDefinition {
  key: string
  label: string
  blocks: FormAccessBlockDefinition[]
}

/**
 * Applicant form controls that operations can reopen independently.
 * Keys are shared by the management page and the applicant-side lock guards.
 */
export const FORM_ACCESS_PAGES: FormAccessPageDefinition[] = [
  {
    key: 'rules',
    label: '場地使用規則',
    blocks: [
      { key: 'rules.acceptance', label: '場地使用規則確認' },
    ],
  },
  {
    key: 'regulations',
    label: '場地相關法規',
    blocks: [
      { key: 'regulations.acceptance', label: '場地相關法規確認' },
    ],
  },
  {
    key: 'basic-info',
    label: '基本資料',
    blocks: [
      { key: 'basic-info.activity-type', label: '活動類型', description: '活動類型、入場方式與活動說明' },
    ],
  },
  {
    key: 'venue-layout',
    label: '場地配置',
    blocks: [
      { key: 'venue-layout.floor-plan', label: '平面圖' },
      { key: 'venue-layout.elevation-plan', label: '立面圖' },
      { key: 'venue-layout.safety-checklist', label: '安全檢核項目' },
      { key: 'venue-layout.entrance-display', label: '入口意象' },
      { key: 'venue-layout.queuing-plan', label: '動線規劃' },
      { key: 'venue-layout.outdoor-market', label: '戶外市集' },
    ],
  },
  {
    key: 'personnel',
    label: '負責人員',
    blocks: [
      { key: 'personnel.responsible-list', label: '負責人員名單' },
    ],
  },
  {
    key: 'insurance',
    label: '保險資料',
    blocks: [
      { key: 'insurance.policy', label: '上傳保險資料', description: '保險單與保險金額、地點確認' },
    ],
  },
  {
    key: 'activity-flow',
    label: '活動流程',
    blocks: [
      { key: 'activity-flow.document', label: '活動流程文件' },
      { key: 'activity-flow.large-items', label: '大型物品或特殊搬運' },
    ],
  },
  {
    key: 'electricity',
    label: '用電需求',
    blocks: [
      { key: 'electricity.demand', label: '用電需求' },
      { key: 'electricity.electrician', label: '電氣技師資料' },
      {
        key: 'electricity.estimates',
        label: '各時段預估用電量（安培）',
        description: '控制有電源設備場地的進場、活動及撤場預估安培欄位',
      },
      { key: 'electricity.twenty-four-hour', label: '24 小時用電' },
      { key: 'electricity.outdoor-power', label: '戶外用電' },
      { key: 'electricity.purposes', label: '用電用途' },
      { key: 'electricity.small-equipment', label: '少量電氣設備' },
      { key: 'electricity.rules', label: '用電規則確認' },
    ],
  },
  {
    key: 'fire-protection',
    label: '消防防護',
    blocks: [
      { key: 'fire-protection.evacuation-plan', label: '消防防護計畫檔案' },
      { key: 'fire-protection.personnel-deployment', label: '消防編組人員配置檔案' },
      { key: 'fire-protection.fire-team', label: '消防編組人員' },
    ],
  },
  {
    key: 'fire-isolation',
    label: '消防隔離',
    blocks: [
      { key: 'fire-isolation.demand', label: '消防隔離需求' },
      { key: 'fire-isolation.site-manager', label: '現場管理人' },
      { key: 'fire-isolation.period', label: '隔離時間' },
      { key: 'fire-isolation.woodwork', label: '木作施工' },
      { key: 'fire-isolation.smoke-effects', label: '特效煙霧' },
      { key: 'fire-isolation.reasons', label: '需啟動消防隔離的原因' },
      { key: 'fire-isolation.safety', label: '安全責任確認' },
    ],
  },
  {
    key: 'vehicle',
    label: '車輛進出',
    blocks: [
      { key: 'vehicle.demand', label: '車輛進出需求' },
      { key: 'vehicle.rules', label: '車輛進場規範' },
      { key: 'vehicle.license-plates', label: '車牌號碼' },
    ],
  },
  {
    key: 'outdoor',
    label: '戶外場地',
    blocks: [
      { key: 'outdoor.installations', label: '戶外裝置' },
      { key: 'outdoor.tent', label: '戶外帳篷' },
      { key: 'outdoor.height', label: '裝置高度' },
      { key: 'outdoor.typhoon', label: '颱風應變' },
    ],
  },
  {
    key: 'inspection',
    label: '場地檢查',
    blocks: [
      { key: 'inspection.move-in', label: '進場階段' },
      { key: 'inspection.event', label: '活動期間' },
      { key: 'inspection.move-out', label: '撤場階段' },
    ],
  },
  {
    key: 'faq',
    label: '常見問題',
    blocks: [
      { key: 'faq.special-requests', label: '其他疑問或特殊需求' },
      { key: 'faq.system-feedback', label: '系統建議' },
    ],
  },
]

export const FORM_ACCESS_BLOCK_KEYS = FORM_ACCESS_PAGES.flatMap(page => page.blocks.map(block => block.key))
