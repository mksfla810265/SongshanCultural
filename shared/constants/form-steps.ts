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

/** Check whether any selected venue is outdoor */
function hasOutdoorVenue(application: Partial<Application>): boolean {
  const venueIds = application.basicInfo?.venueIds ?? []
  return venueIds.some((id) => {
    const venue = VENUES.find((v) => v.id === id)
    return venue?.category === 'outdoor'
  })
}

/** All form steps for the applicant application flow */
export const FORM_STEPS: FormStep[] = [
  {
    key: 'rules',
    label: '場地使用規則',
    path: '/apply/rules',
    required: true,
  },
  {
    key: 'regulations',
    label: '場地相關法規',
    path: '/apply/regulations',
    required: true,
  },
  {
    key: 'coordination',
    label: '協調時間',
    path: '/apply/coordination',
    required: false,
  },
  {
    key: 'violation',
    label: '違規事項',
    path: '/apply/violation',
    required: false,
  },
  {
    key: 'downloads',
    label: '下載專區',
    path: '/apply/downloads',
    required: false,
  },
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
    label: '負責人員',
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
  },
  {
    key: 'fire-protection',
    label: '消防防護',
    path: '/apply/fire-protection',
    required: true,
  },
  {
    key: 'fire-isolation',
    label: '消防隔離',
    path: '/apply/fire-isolation',
    required: true,
  },
  {
    key: 'vehicle',
    label: '車輛進出',
    path: '/apply/vehicle',
    required: false,
  },
  {
    key: 'outdoor',
    label: '戶外場地',
    path: '/apply/outdoor',
    required: true,
    conditionFn: hasOutdoorVenue,
  },
  {
    key: 'inspection',
    label: '場地檢查',
    path: '/apply/inspection',
    required: true,
  },
  {
    key: 'faq',
    label: '常見問題',
    path: '/apply/faq',
    required: false,
  },
]

/** Steps whose fields can be independently opened for applicant editing. */
export const EDITABLE_FORM_STEP_KEYS = FORM_STEPS
  .filter((step) => !['coordination', 'violation', 'downloads'].includes(step.key))
  .map((step) => step.key)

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
