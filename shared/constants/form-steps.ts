import type { Application } from '../types'
import { VENUES } from './venues'

/** Definition of a single form step */
export interface FormStep {
  key: string
  label: string
  path: string
  required: boolean
  /** When provided, the step is only visible if this returns true */
  conditionFn?: (application: Partial<Application>) => boolean
}

/** Check whether any selected venue is indoor */
function hasIndoorVenue(application: Partial<Application>): boolean {
  const venueIds = application.basicInfo?.venueIds ?? []
  return venueIds.some((id) => {
    const venue = VENUES.find((v) => v.id === id)
    return venue?.category === 'indoor'
  })
}

/** Check whether any selected venue is outdoor */
function hasOutdoorVenue(application: Partial<Application>): boolean {
  const venueIds = application.basicInfo?.venueIds ?? []
  return venueIds.some((id) => {
    const venue = VENUES.find((v) => v.id === id)
    return venue?.category === 'outdoor'
  })
}

/** Check whether any selected venue has fire protection facilities */
function hasFireProtectionVenue(application: Partial<Application>): boolean {
  const venueIds = application.basicInfo?.venueIds ?? []
  return venueIds.some((id) => {
    const venue = VENUES.find((v) => v.id === id)
    return venue?.hasFireProtection === true
  })
}

/** All form steps for the applicant application flow */
export const FORM_STEPS: FormStep[] = [
  {
    key: 'basic-info',
    label: '基本資料',
    path: '/apply/basic-info',
    required: true,
  },
  {
    key: 'venue-layout',
    label: '場地配置',
    path: '/apply/venue-layout',
    required: true,
  },
  {
    key: 'personnel',
    label: '人員配置',
    path: '/apply/personnel',
    required: true,
  },
  {
    key: 'insurance',
    label: '保險資料',
    path: '/apply/insurance',
    required: true,
  },
  {
    key: 'activity-flow',
    label: '活動流程',
    path: '/apply/activity-flow',
    required: true,
  },
  {
    key: 'electricity',
    label: '用電需求',
    path: '/apply/electricity',
    required: true,
    conditionFn: hasIndoorVenue,
  },
  {
    key: 'vehicle',
    label: '車輛進出',
    path: '/apply/vehicle',
    required: false,
  },
  {
    key: 'fire-protection',
    label: '消防安全',
    path: '/apply/fire-protection',
    required: true,
    conditionFn: hasFireProtectionVenue,
  },
  {
    key: 'fire-isolation',
    label: '防火區劃',
    path: '/apply/fire-isolation',
    required: true,
    conditionFn: hasFireProtectionVenue,
  },
  {
    key: 'outdoor',
    label: '戶外場地',
    path: '/apply/outdoor',
    required: true,
    conditionFn: hasOutdoorVenue,
  },
  {
    key: 'coordination',
    label: '協調事項',
    path: '/apply/coordination',
    required: false,
  },
  {
    key: 'promotion',
    label: '宣傳計畫',
    path: '/apply/promotion',
    required: false,
  },
  {
    key: 'inspection',
    label: '場地檢查',
    path: '/apply/inspection',
    required: true,
  },
  {
    key: 'rules',
    label: '場地使用規範',
    path: '/apply/rules',
    required: true,
  },
  {
    key: 'regulations',
    label: '相關法規',
    path: '/apply/regulations',
    required: true,
  },
  {
    key: 'faq',
    label: '常見問題',
    path: '/apply/faq',
    required: false,
  },
]

/**
 * Return the visible form steps given the current application state.
 * Steps without a conditionFn are always visible.
 */
export function getVisibleSteps(application: Partial<Application>): FormStep[] {
  return FORM_STEPS.filter(
    (step) => !step.conditionFn || step.conditionFn(application),
  )
}

/**
 * Return only the required visible steps.
 */
export function getRequiredSteps(application: Partial<Application>): FormStep[] {
  return getVisibleSteps(application).filter((step) => step.required)
}
