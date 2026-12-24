import { schema } from '@vms/core'
import { FORM_ACCESS_BLOCK_KEYS } from '#shared/constants/form-access'
import { daysBetween, toDateOnly } from '../utils/taipeiTime'
import { isBlank, list, pick } from '../utils/values'

/**
 * The application form: its sections, and which parts of it the applicant may
 * edit once it has been submitted. No database access here.
 */

export type Application = typeof schema.applications.$inferSelect
export type BasicInfo = typeof schema.applicationBasicInfos.$inferSelect

/** Section key (as in the API payload) => its table. The order is the payload's order. */
export const SECTION_TABLES = {
  basicInfo: schema.applicationBasicInfos,
  venueLayout: schema.applicationVenueLayouts,
  personnel: schema.applicationPersonnels,
  insurance: schema.applicationInsurances,
  activityFlow: schema.applicationActivityFlows,
  electricity: schema.applicationElectricities,
  vehicle: schema.applicationVehicles,
  fireProtection: schema.applicationFireProtections,
  fireIsolation: schema.applicationFireIsolations,
  outdoor: schema.applicationOutdoors,
  inspection: schema.applicationInspections,
  rules: schema.applicationRules,
  regulations: schema.applicationRegulations,
  faq: schema.applicationFaqs,
} as const

export type SectionKey = keyof typeof SECTION_TABLES
export type Sections = { [K in SectionKey]: (typeof SECTION_TABLES)[K]['$inferSelect'] | null }

export const SECTION_KEYS = Object.keys(SECTION_TABLES) as SectionKey[]

/** Sections stored as one JSON document. */
const DOCUMENT_SECTIONS: ReadonlySet<SectionKey> = new Set(['rules', 'regulations', 'faq'])

export function isDocumentSection(key: SectionKey): key is 'rules' | 'regulations' | 'faq' {
  return DOCUMENT_SECTIONS.has(key)
}

export function isSectionKey(key: string): key is SectionKey {
  return Object.hasOwn(SECTION_TABLES, key)
}

/** 'basicInfo' => 'basic-info', the name used in URLs and access lists. */
export function sectionSlug(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
}

/** 'basic-info' => 'basicInfo'; null when there is no such section. */
export function sectionFromSlug(slug: string): SectionKey | null {
  const key = slug.replace(/-+([a-z0-9])/gi, (_, letter: string) => letter.toUpperCase())
  return isSectionKey(key) ? key : null
}

const SECTION_SLUGS = SECTION_KEYS.map(sectionSlug)

/** Fields each separately lockable block covers. '*' means the whole section. */
const BLOCK_FIELDS: Record<string, readonly string[]> = {
  'rules.acceptance': ['*'],
  'basic-info.activity-type': ['activityType', 'admissionType', 'activityDescription'],
  'venue-layout.floor-plan': ['floorPlanFileId'],
  'venue-layout.elevation-plan': ['elevationPlanFileId'],
  'venue-layout.safety-checklist': ['safetyChecklist'],
  'venue-layout.entrance-display': ['hasEntranceDisplay', 'entranceDisplayFileId', 'securitySensorAware'],
  'venue-layout.queuing-plan': ['hasQueuingPlan', 'estimatedDailyAttendance', 'queuingPlanFileId', 'queuingAwayFromWarehouse5'],
  'venue-layout.outdoor-market': ['outdoorMarket'],
  'personnel.responsible-list': ['personnel'],
  'insurance.policy': ['policyFileId', 'confirmedAmountAndLocation'],
  'activity-flow.document': ['flowFileId'],
  'activity-flow.large-items': ['hasLargeItems', 'largeItemRouteExplained'],
  'electricity.demand': ['needsElectricity'],
  'electricity.electrician': ['electricianName', 'electricianPhone', 'electricianLicenseFileId'],
  'electricity.estimates': ['powerEstimates'],
  'electricity.twenty-four-hour': ['needs24Hour', 'has24HourBreaker', 'equipment24Hour'],
  'electricity.outdoor-power': ['needsOutdoorPower', 'hasOutdoorBreakerAndRCD', 'outdoorEquipment'],
  'electricity.small-equipment': ['smallEquipmentOnly', 'smallEquipmentList'],
  'fire-protection.evacuation-plan': ['evacuationPlanFileId', 'fireExtinguisherPlacement', 'minFireExtinguishers'],
  'fire-isolation.demand': ['needsFireIsolation'],
  'fire-isolation.site-manager': ['siteManager'],
  'fire-isolation.period': ['isolationSchedules'],
  'fire-isolation.woodwork': ['hasWoodwork', 'woodworkFloorProtection'],
  'fire-isolation.smoke-effects': ['hasSmokeEffects', 'smokeEffectFireExtinguisher'],
  'fire-isolation.reasons': ['reasons'],
  'fire-isolation.safety': ['safetyResponsibility'],
  'vehicle.demand': ['needsVehicleAccess'],
  'vehicle.rules': ['vehicleRules'],
  'vehicle.license-plates': ['responsiblePerson', 'contactPhone', 'licensePlates'],
  'outdoor.installations': ['hasOutdoorInstallations', 'outdoorDescriptionFileId', 'outdoorCanvasIsBreathable'],
  'outdoor.tent': ['hasOutdoorTent', 'tentPermitScreenshotFileId', 'tentPermitDocumentFileId'],
  'outdoor.height': ['heightOver2m', 'structuralSafetyCertFileId'],
  'outdoor.typhoon': ['typhoonCooperation'],
  'inspection.move-in': ['venueHandoverTime', 'outdoorHandoverTime', 'equipmentPickupTime', 'powerConnectionTime', 'networkConnectionTime'],
  'inspection.event': ['safetyInspectionTime'],
  'inspection.move-out': ['networkDisconnectTime', 'powerDisconnectTime', 'equipmentReturnTime', 'venueReturnTime'],
  'faq.special-requests': ['specialRequests'],
  'faq.system-feedback': ['systemFeedback'],
}

/** Every lockable block, in the order of the management page. */
export const BLOCK_KEYS: readonly string[] = FORM_ACCESS_BLOCK_KEYS

export const blockSection = (block: string) => block.slice(0, block.indexOf('.'))

export function blocksOfSection(slug: string): string[] {
  return BLOCK_KEYS.filter((block) => blockSection(block) === slug)
}

/** The sections (slugs) the blocks belong to, in form order. */
export function sectionsOfBlocks(blocks: readonly string[]): string[] {
  const sections = new Set(blocks.map(blockSection))
  return SECTION_SLUGS.filter((slug) => sections.has(slug))
}

type FormState = Pick<Application, 'submittedAt' | 'formReopenedAt' | 'editableSections' | 'editableBlocks'>

/** Blocks the applicant may edit now: all before submission, afterwards those operations reopened. */
export function editableBlocks(app: FormState): string[] {
  if (!app.submittedAt) return [...BLOCK_KEYS]
  if (Array.isArray(app.editableBlocks)) {
    const open = new Set(app.editableBlocks)
    return BLOCK_KEYS.filter((block) => open.has(block))
  }
  // Reopened before blocks existed: whole sections, or the whole form.
  const sections = Array.isArray(app.editableSections)
    ? SECTION_SLUGS.filter((slug) => (app.editableSections as unknown[]).includes(slug))
    : app.formReopenedAt ? SECTION_SLUGS : []
  return sections.flatMap(blocksOfSection)
}

export function editableSections(app: FormState): string[] {
  return sectionsOfBlocks(editableBlocks(app))
}

export function isFormEditable(app: FormState): boolean {
  return editableSections(app).length > 0
}

/** Submitted, and nothing has been reopened since. */
export function isFormLocked(app: FormState): boolean {
  return app.submittedAt !== null && !isFormEditable(app)
}

export function isSectionEditable(app: FormState, key: string): boolean {
  return editableSections(app).includes(sectionSlug(key))
}

/** The access state the pages use to lock their controls. */
export function formLockPayload(app: FormState) {
  const blocks = editableBlocks(app)
  const sections = sectionsOfBlocks(blocks)
  return {
    canEdit: sections.length > 0,
    editableSections: sections,
    sectionLocks: Object.fromEntries(SECTION_SLUGS.map((slug) => [slug, !sections.includes(slug)])),
    editableBlocks: blocks,
    blockLocks: Object.fromEntries(BLOCK_KEYS.map((block) => [block, !blocks.includes(block)])),
  }
}

/** Drops the fields of a submitted form that have not been reopened. */
export function keepEditableFields(app: FormState, key: SectionKey, data: Record<string, any>): Record<string, any> {
  if (!app.submittedAt) return data
  const slug = sectionSlug(key)
  const fields = editableBlocks(app)
    .filter((block) => blockSection(block) === slug)
    .flatMap((block) => BLOCK_FIELDS[block] ?? [])
  return fields.includes('*') ? data : pick(data, fields)
}

/** Days from start to end, both included; null when either is missing or they are reversed. */
function inclusiveDays(start: unknown, end: unknown): number | null {
  const from = toDateOnly(start)
  const to = toDateOnly(end)
  return from && to && to >= from ? daysBetween(from, to) + 1 : null
}

/** Activities shorter than 7 days need no fire protection plan. */
export function isFirePlanExempt(basicInfo: BasicInfo | null | undefined): boolean {
  if (!basicInfo) return false
  const isShort = (start: unknown, end: unknown) => {
    const days = inclusiveDays(start, end)
    return days !== null && days < 7
  }
  const periods = basicInfo.venueApplicationDates
  if (periods && typeof periods === 'object' && !isBlank(periods)) {
    return Object.values(periods).every((period: any) => isShort(period?.activity?.start, period?.activity?.end))
  }
  return isShort(basicInfo.activityStartDate, basicInfo.activityEndDate)
}

export function venueIdsOf(basicInfo: Pick<BasicInfo, 'venueIds'> | null | undefined): string[] {
  return list<string>(basicInfo?.venueIds)
}
