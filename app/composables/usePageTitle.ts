import { FORM_STEPS } from '~~/shared/constants/form-steps'
import { ACTIVITY_SEARCH_PATHS, getActivitySearchBasePath } from '~~/shared/constants/activity-search'

const STATIC_PAGE_TITLES: Record<string, string> = {
  '/': '首頁',
  '/login': '登入',
  '/apply': '場地使用申請',
  '/admin': '總覽',
  '/admin/accounts': '帳號管理',
  '/admin/operations': '被指派活動',
  '/admin/operations/accounts': '帳號管理',
  '/admin/operations/assignments': '活動單位指派',
  '/admin/operations/case-closure': '結案作業',
  '/admin/operations/file-download': '檔案下載',
  [ACTIVITY_SEARCH_PATHS.venueOps]: '活動查詢',
  [ACTIVITY_SEARCH_PATHS.operations]: '活動查詢',
  [ACTIVITY_SEARCH_PATHS.business]: '活動查詢',
  [ACTIVITY_SEARCH_PATHS.admin]: '活動查詢',
  '/admin/venue-ops/accounts': '帳號管理',
  '/admin/venue-ops/handover-items': '交接事項',
  '/admin/venue-ops/schedule': '場務排班',
  '/admin/security': '場地使用負責人員',
  '/admin/security/accounts': '帳號管理',
  '/admin/security/handover-schedule': '點交點回時程表',
  '/admin/security/personnel': '場地使用負責人員',
  '/admin/electrical': '場地使用確認',
  '/admin/electrical/accounts': '帳號管理',
  '/admin/electrical/pond': '生態水位池',
  '/admin/electrical/power-usage': '用電紀錄',
  '/admin/electrical/venue-usage-confirmation': '場地使用確認',
  '/admin/business': '場地實際使用時間表',
  '/admin/business/accounts': '帳號管理',
  '/admin/business/usage-times': '場地實際使用時間表',
  '/admin/business/venue-utilization': '場地使用率',
  '/admin/business/verify': '活動單位申請與查詢',
  '/admin/daily': '每日活動',
  '/admin/visitor-count': '人流統計',
}

const ACTIVITY_SECTION_TITLES: Record<string, string> = {
  anomalies: '活動異常紀錄',
  equipment: '借用單',
  'form-access': '表單開放管理',
  charges: '收費項目',
  'door-access': '開關門紀錄',
  handover: '場地設備點交／點回',
  meeting: '技術會議紀錄',
  power: '接拆電',
  safety: '安全檢查',
  violation: '違規紀錄',
}

function normalizePath(path: string) {
  const cleanPath = path.split('?')[0].split('#')[0]
  return cleanPath.length > 1 ? cleanPath.replace(/\/+$/, '') : cleanPath
}

export function resolvePageTitle(path: string): string | null {
  const normalizedPath = normalizePath(path)
  const staticTitle = STATIC_PAGE_TITLES[normalizedPath]

  if (staticTitle) return staticTitle

  const applicationMatch = normalizedPath.match(/^\/apply\/[^/]+\/([^/]+)$/)
  if (applicationMatch) {
    const sectionKey = applicationMatch[1]

    if (sectionKey === 'preview') return '送出前確認'
    if (sectionKey === 'promotion') return '場地檢查'

    return FORM_STEPS.find(step => step.key === sectionKey)?.label ?? null
  }

  if (/^\/admin\/operations\/case-closure\/[^/]+$/.test(normalizedPath)) {
    return '結案資訊'
  }

  const activityBasePath = getActivitySearchBasePath(normalizedPath) ?? '/admin/operations'
  const activityMatch = normalizedPath.startsWith(`${activityBasePath}/`)
    ? normalizedPath.slice(activityBasePath.length).match(/^\/[^/]+(?:\/([^/]+))?$/)
    : null
  if (activityMatch) {
    const sectionKey = activityMatch[1]
    return sectionKey ? ACTIVITY_SECTION_TITLES[sectionKey] ?? null : '活動詳情'
  }

  return null
}

export function usePageTitle() {
  const route = useRoute()
  const config = useRuntimeConfig()
  const appName = String(config.public.appName)

  const pageName = computed(() => {
    const metaTitle = route.meta.title
    return typeof metaTitle === 'string' && metaTitle.trim()
      ? metaTitle
      : resolvePageTitle(route.path)
  })

  useHead(() => ({
    title: pageName.value ? `${pageName.value} | ${appName}` : appName,
  }))
}
