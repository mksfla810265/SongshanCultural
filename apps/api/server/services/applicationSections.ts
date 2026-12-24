import { eq } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import type { Db } from '../utils/db'
import { httpError } from '../utils/errors'
import { isoOrNull } from '../utils/taipeiTime'
import { serializeRow, toColumnValues } from '../utils/rows'
import { isRecord } from '../utils/input'
import { isBlank, isUnset, list, pick, text } from '../utils/values'
import { canonicalVenueId, normalizeVenueIds, venueName } from '../utils/venueCatalog'
import {
  formLockPayload, isDocumentSection, SECTION_KEYS, SECTION_TABLES, sectionFromSlug, venueIdsOf,
  type Application, type BasicInfo, type SectionKey, type Sections,
} from './applicationForm'
import { basicInfoOf, caseClosureOf, sectionsOf } from './applications'
import { retentionPayload } from './caseRetention'
import { estimateSourceKey, largeConnectorSupplies } from './powerSupplies'
import { effectiveStatus, revisionCount, workflowLogsOf } from './workflow'

/** Saving and presenting the sections of the application form. */

type Data = Record<string, any>

/** Payload names that differ from the column's property name. */
const RENAMED: Partial<Record<SectionKey, Record<string, string>>> = {
  electricity: { hasOutdoorBreakerAndRCD: 'hasOutdoorBreakerAndRcd' },
}

const SECTION_FIELDS: Partial<Record<SectionKey, readonly string[]>> = {
  fireProtection: ['activityName', 'activityLocation', 'evacuationPlanFileId', 'fireExtinguisherPlacement', 'minFireExtinguishers'],
  fireIsolation: [
    'needsFireIsolation', 'activityName', 'activityLocation', 'siteManager', 'isolationSchedules', 'reasons',
    'hasWoodwork', 'woodworkFloorProtection', 'hasSmokeEffects', 'smokeEffectFireExtinguisher', 'safetyResponsibility',
  ],
  inspection: [
    'venueHandoverTime', 'outdoorHandoverTime', 'equipmentPickupTime', 'powerConnectionTime', 'networkConnectionTime',
    'safetyInspectionTime', 'networkDisconnectTime', 'powerDisconnectTime', 'equipmentReturnTime', 'venueReturnTime',
  ],
  vehicle: ['needsVehicleAccess', 'vehicleRules', 'responsiblePerson', 'contactPhone', 'licensePlates'],
}

/** Stores the given fields of a section, creating it when needed, and marks it as filled in. */
export async function saveSection(application: Application, key: SectionKey, input: Data, db: Db) {
  const data = await normalizeSection(application, key, input, db)
  const table = SECTION_TABLES[key]
  const now = new Date()

  let values: Data
  if (isDocumentSection(key)) {
    const existing = (await sectionsOf([application.id], db, [key])).get(application.id)![key] as { data: unknown } | null
    values = { data: { ...(isRecord(existing?.data) ? existing.data : {}), ...data } }
  } else {
    const names = RENAMED[key] ?? {}
    values = toColumnValues(table, Object.fromEntries(Object.entries(data).map(([name, value]) => [names[name] ?? name, value])))
  }
  await db.insert(table)
    .values({ ...values, applicationId: application.id, createdAt: now, updatedAt: now } as any)
    .onDuplicateKeyUpdate({ set: { ...values, updatedAt: now } })

  // While drafting, any data counts as filled in; submitting checks properly.
  application.completionStatus = { ...application.completionStatus, [key]: !isUnset(data) }
  await db.update(schema.applications)
    .set({ completionStatus: application.completionStatus, updatedAt: now })
    .where(eq(schema.applications.id, application.id))
}

async function normalizeSection(application: Application, key: SectionKey, input: Data, db: Db): Promise<Data> {
  const fields = SECTION_FIELDS[key]
  const data = fields ? pick(input, fields) : { ...input }

  switch (key) {
    case 'electricity': {
      if (Array.isArray(data.powerEstimates)) data.powerEstimates = await normalizeEstimates(data.powerEstimates, db)
      if (Array.isArray(data.smallEquipmentList)) {
        data.smallEquipmentList = data.smallEquipmentList.map((item) =>
          isRecord(item) ? pick(item, ['name', 'quantity', 'wattage', 'voltage', 'notes']) : item)
      }
      return data
    }
    case 'fireIsolation': {
      if (Object.hasOwn(data, 'isolationSchedules')) {
        const rented = normalizeVenueIds(venueIdsOf(await basicInfoOf(application.id, db)))
        data.isolationSchedules = normalizeIsolationSchedules(data.isolationSchedules, rented)
        const first = data.isolationSchedules[0]?.periods[0]
        data.isolationStartTime = first?.startTime || null
        data.isolationEndTime = first?.endTime || null
      }
      return data
    }
    case 'vehicle': {
      const plates: Data[] = normalizeLicensePlates(data.licensePlates)
      const hasContact = Object.hasOwn(data, 'responsiblePerson') || Object.hasOwn(data, 'contactPhone')
      if (plates.length === 0 && hasContact) plates.push({ plateNumber: '' })
      // The contact has no columns of its own: it is kept on the first plate.
      if (plates[0]) {
        if (Object.hasOwn(data, 'responsiblePerson')) plates[0].responsiblePerson = text(data.responsiblePerson)
        if (Object.hasOwn(data, 'contactPhone')) plates[0].contactPhone = text(data.contactPhone)
      }
      data.licensePlates = plates
      delete data.responsiblePerson
      delete data.contactPhone
      return data
    }
    case 'venueLayout': {
      if (data.hasEntranceDisplay === 'no') data.securitySensorAware = false
      if (data.hasQueuingPlan === 'no') {
        data.estimatedDailyAttendance = null
        data.queuingAwayFromWarehouse5 = false
      }
      return data
    }
    default:
      return data
  }
}

/** One estimate per power supply, each tied to its supply where that can be told. */
async function normalizeEstimates(estimates: unknown[], db: Db): Promise<unknown[]> {
  const result: unknown[] = []
  const seen = new Set<string>()
  for (const estimate of estimates) {
    if (!isRecord(estimate)) {
      result.push(estimate)
      continue
    }
    const item = pick(estimate, ['key', 'sourceKey', 'venueId', 'venueName', 'breakerAmps', 'phaseR', 'phaseS', 'phaseT'])
    for (const field of ['breakerAmps', 'phaseR', 'phaseS', 'phaseT']) item[field] ??= null
    const venueId = canonicalVenueId(item.venueId)
    if (venueId) {
      item.sourceKey = estimateSourceKey(item, await largeConnectorSupplies(venueId, db))
      item.key = `${venueId}:${item.sourceKey ?? 'legacy'}`
      item.venueId = venueId
      if (seen.has(item.key)) continue
      seen.add(item.key)
    }
    result.push(item)
  }
  return result
}

function normalizeLicensePlates(value: unknown): { plateNumber: string }[] {
  return list(value).map((item) => ({
    plateNumber: text(typeof item === 'string' ? item : item?.plateNumber).toUpperCase(),
  }))
}

interface IsolationSchedule {
  venueId: string
  venueName: string
  periods: { startTime: any; endTime: any }[]
}

/** One entry per rented venue, its periods in order; filled-in periods come before empty ones. */
function normalizeIsolationSchedules(value: unknown, rentedVenueIds: readonly string[]): IsolationSchedule[] {
  const schedules = new Map<string, IsolationSchedule>()
  for (const schedule of list(value).filter(isRecord)) {
    const venueId = canonicalVenueId(schedule.venueId)
    if (!venueId || schedules.has(venueId)) continue
    if (rentedVenueIds.length > 0 && !rentedVenueIds.includes(venueId)) continue

    const periods = list(schedule.periods).filter(isRecord)
      .map((period) => ({ startTime: text(period.startTime), endTime: text(period.endTime) }))
      .sort((a, b) => {
        if (!a.startTime || !b.startTime) return Number(!a.startTime) - Number(!b.startTime)
        return compare(a.startTime, b.startTime) || compare(a.endTime, b.endTime)
      })
    schedules.set(venueId, {
      venueId,
      venueName: venueName(venueId) ?? (text(schedule.venueName) || venueId),
      periods,
    })
  }
  return [...schedules.values()]
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Schedules for every rented venue; applications from before per-venue schedules had a single period. */
function isolationSchedulesPayload(section: Data, basicInfo: BasicInfo | null): IsolationSchedule[] {
  const rented = normalizeVenueIds(venueIdsOf(basicInfo))
  let schedules = normalizeIsolationSchedules(section.isolationSchedules, rented)
  const { isolationStartTime: startTime, isolationEndTime: endTime } = section
  if (schedules.length === 0 && (startTime || endTime)) {
    const venueId = rented[0] ?? ''
    schedules = [{
      venueId,
      venueName: venueName(venueId) ?? (venueId || (section.activityLocation ?? '未指定場地')),
      periods: [{ startTime, endTime }],
    }]
  }
  if (rented.length === 0) return schedules
  if (schedules.length === 0 && section.needsFireIsolation !== true) return []
  return rented.map((venueId) => schedules.find((schedule) => schedule.venueId === venueId)
    ?? { venueId, venueName: venueName(venueId) ?? venueId, periods: [] })
}

/** A section as the pages get it, or null when it was never saved. */
export function sectionPayload(key: SectionKey, sections: Sections): Data | null {
  const section = sections[key]
  if (!section) return null
  if (isDocumentSection(key)) {
    const { data } = section as { data: unknown }
    return isUnset(data) ? {} : data as Data
  }

  const names = Object.fromEntries(Object.entries(RENAMED[key] ?? {}).map(([name, column]) => [column, name]))
  const payload: Data = Object.fromEntries(Object.entries(serializeRow(SECTION_TABLES[key], section))
    .map(([name, value]) => [names[name] ?? name, value]))
  if (key === 'vehicle') {
    const contact = isRecord(payload.licensePlates?.[0]) ? payload.licensePlates[0] : {}
    payload.responsiblePerson = text(contact.responsiblePerson)
    payload.contactPhone = text(contact.contactPhone)
    payload.licensePlates = normalizeLicensePlates(payload.licensePlates)
  }
  if (key === 'fireIsolation') {
    payload.isolationSchedules = isolationSchedulesPayload(payload, sections.basicInfo)
  }
  return payload
}

/** The whole application with all its sections. */
export async function applicationPayload(application: Application, db: Db = getDb()) {
  const sections = (await sectionsOf([application.id], db)).get(application.id)!
  const logs = (await workflowLogsOf([application.id], db)).get(application.id)!
  const locks = formLockPayload(application)
  return {
    id: String(application.id),
    status: effectiveStatus(application, logs),
    currentRevision: revisionCount(application, logs),
    applicantId: String(application.applicantId),
    completionStatus: isBlank(application.completionStatus) ? {} : application.completionStatus,
    submittedAt: isoOrNull(application.submittedAt),
    formReopenedAt: isoOrNull(application.formReopenedAt),
    formReopenedBy: application.formReopenedBy === null ? null : String(application.formReopenedBy),
    formLocked: application.submittedAt !== null && !locks.canEdit,
    ...locks,
    createdAt: isoOrNull(application.createdAt),
    updatedAt: isoOrNull(application.updatedAt),
    ...retentionPayload(await caseClosureOf(application.id, db)),
    ...Object.fromEntries(SECTION_KEYS.map((key) => [key, sectionPayload(key, sections)])),
  }
}

/** One section by its URL name; {} when it was never saved. */
export async function sectionResponse(application: Application, slug: string, db: Db = getDb()) {
  const key = sectionFromSlug(slug)
  if (!key) throw httpError(404, `未知的區段: ${slug}`)
  const sections = await sectionsOf([application.id], db, [...new Set<SectionKey>([key, 'basicInfo'])])
  return sectionPayload(key, sections.get(application.id)!) ?? {}
}

/** The basic information shown in lists. */
export function basicInfoListPayload(basicInfo: BasicInfo | null | undefined) {
  if (!basicInfo) return null
  return {
    organizationName: basicInfo.organizationName,
    unifiedBusinessNumber: basicInfo.unifiedBusinessNumber,
    activityName: basicInfo.activityName,
    activityDescription: basicInfo.activityDescription,
    venueIds: basicInfo.venueIds,
    moveInStartDate: basicInfo.moveInStartDate,
    moveInEndDate: basicInfo.moveInEndDate,
    activityStartDate: basicInfo.activityStartDate,
    activityEndDate: basicInfo.activityEndDate,
    moveOutStartDate: basicInfo.moveOutStartDate,
    moveOutEndDate: basicInfo.moveOutEndDate,
    elseDate: basicInfo.elseDate,
    venueApplicationDates: basicInfo.venueApplicationDates,
    primaryContact: basicInfo.primaryContact,
    phoneList: basicInfo.phoneList,
    businessContacts: basicInfo.businessContacts,
    businessAttachmentFileIds: basicInfo.businessAttachmentFileIds,
  }
}
