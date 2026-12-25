import { and, asc, eq, getTableColumns, inArray, sql } from 'drizzle-orm'
import { getDb, loadSignatureImages, schema } from '@vms/core'
import { isRecord } from '../utils/input'
import { plainTextOf } from '../utils/richText'
import { isoOrNull, taipeiDate } from '../utils/taipeiTime'
import { groupBy, isBlank, list, text } from '../utils/values'
import { canonicalVenueId, venueName } from '../utils/venueCatalog'
import type { Application, BasicInfo, Sections } from './applicationForm'
import { sectionsOf, usersById } from './applications'
import { filesById, missingFileIds } from './attachments'
import { isHandoverConfirmed } from './caseClosureChecks'
import { actualTimes, entrySignature } from './doorAccess'
import {
  scheduledDates, SCHEDULED_ENTRY_TIME, SCHEDULED_EXIT_TIME, stageLabel, weekdayLabel, type DoorAccessStage,
} from './doorAccessSchedule'
import { borrowSheetOf } from './equipmentBorrowing'
import { powerSignatureRecords, signableDevices, SIGNATURE_SLOTS } from './powerSignatures'
import {
  CHECKLIST_LABELS, failedKeys, inspectionLabel, inspectionRows, inspectionSignatures, latestInspections, photoFileIds, signatureTimes,
} from './safetyInspections'

/** Everything recorded about a case, in the sections the closure page lists and prints. */

interface Field {
  label: string
  value: string
}

interface Signature {
  label: string
  signature: string | null | undefined
  savedAt?: string | null
}

type Tone = 'success' | 'warning' | 'danger' | 'neutral'

/** Left out of the item when there is nothing to show. */
function field(label: string, value: string | number | null | undefined): Field | null {
  return value === null || value === undefined || value === '' ? null : { label, value: String(value) }
}

const present = (fields: (Field | null)[]): Field[] => fields.filter((item) => item !== null)

function item(id: string, title: string, status: string, tone: Tone, occurredAt: string | null, fields: (Field | null)[]) {
  return { id, title, status, tone, occurredAt, fields: present(fields) }
}

function section<T>(key: string, label: string, items: T[], count = items.length) {
  return { key, label, count, items }
}

const joined = (parts: (string | null | undefined | false)[], separator = '、') => parts.filter(Boolean).join(separator)

const amount = (value: number) => `NT$ ${value.toLocaleString('en-US')}`

function equipmentText(items: unknown): string {
  return joined(list(items).filter(isRecord).map((entry) => {
    const name = text(entry.name)
    const quantity = Math.trunc(Number(entry.quantity)) || 0
    return name && quantity > 0 && `${name} × ${quantity}`
  }))
}

const signatureOrNull = (value: unknown) => (typeof value === 'string' && value.trim() !== '' ? value : null)

async function handoverSection(applicationId: number) {
  const db = getDb()
  const table = schema.venueOpsHandovers
  const rows = await db.select().from(table).where(eq(table.applicationId, applicationId))
    .orderBy(asc(table.timestamp), asc(table.id))
  await loadSignatureImages(db, 'handover', rows)
  return section('handover', '點交點回', rows.map((row) => {
    const isReturn = row.mode === 'return'
    const sheet = isRecord(row.equipmentHandoverSheet) ? row.equipmentHandoverSheet : {}
    const isCompleted = isHandoverConfirmed(row)
    const signatures: Signature[] = [
      {
        label: '活動單位',
        signature: sheet.signatures?.applicant ?? row.applicantSignature,
        savedAt: sheet.signatureSavedAt?.applicant ?? null,
      },
      { label: '場務單位', signature: sheet.signatures?.venueOps ?? row.venueOpsSignature },
    ]
    const venue = venueName(row.venueId ?? '') ?? row.venueId ?? '未指定場地'
    return {
      ...item(
        String(row.id), `${venue}｜${isReturn ? '點回' : '點交'}`,
        isCompleted ? '已完成' : '未完成', isCompleted ? 'success' : 'warning', isoOrNull(row.timestamp),
        [
          field('作業類型', isReturn ? '場地點回' : '設備點交'),
          field('完成確認', isCompleted ? '已確認' : '尚未確認'),
          field('設備項目', isReturn ? null : equipmentText(sheet.items)),
          field('其他事項', row.otherNotes),
        ],
      ),
      signatures,
    }
  }))
}

type PowerRecord = typeof schema.venueOpsPowers.$inferSelect

/** The activity's single sign-off per stage, from before devices were signed for one by one or for venues without any. */
function stageItems(records: ReadonlyMap<string, PowerRecord>, titlePrefix: string) {
  const definitions = Object.entries(SIGNATURE_SLOTS).flatMap(([mode, slots]) =>
    Object.entries(slots).map(([key, title]) => ({ mode, key: key as keyof PowerRecord, title })))
  return definitions.map(({ mode, key, title }) => {
    const record = records.get(mode)
    const signature = signatureOrNull(record?.[key])
    const phases = record && joined((['R', 'S', 'T'] as const).map((phase) => {
      const amps = record[`phase${phase}`]
      return amps !== null && `${phase} ${amps}A`
    }))
    return {
      ...item(
        `${mode}-${String(key).replace('Signature', '')}`, titlePrefix + title,
        signature ? '已簽名' : '尚未簽名', signature ? 'success' : 'neutral', null,
        record && mode !== 'shared'
          ? [
              field('電氣人員', record.electricianName),
              field('聯絡電話', record.electricianPhone),
              field('三相用電', phases),
              field('用電需求', joined([record.needs24Hour && '24 小時用電', record.needsOutdoor && '戶外用電']) || '無特殊需求'),
            ]
          : [],
      ),
      signature,
      signatureSavedAt: signature ? (record!.signatureSavedAt as Record<string, string> | null)?.[key] ?? null : null,
    }
  })
}

const ESTIMATE_LABELS = [['breakerAmps', '無熔絲開關'], ['phaseR', 'R 相'], ['phaseS', 'S 相'], ['phaseT', 'T 相']] as const

const ampsText = (value: unknown) => (value === null || value === undefined ? '未填寫' : `${value} A`)

/** One device with its signatures. An archived one is no longer part of the application: only what was signed is shown. */
function deviceItem(key: string, title: string, records: Record<string, any>[], { estimate, isArchived = false }: {
  estimate?: Record<string, any>
  isArchived?: boolean
}) {
  const slots = Object.entries(SIGNATURE_SLOTS).flatMap(([mode, labels]) => {
    const record = records.find((entry) => entry.mode === mode)
    return Object.entries(labels).map(([slot, label]): Signature => ({
      label,
      signature: signatureOrNull(record?.[slot]),
      savedAt: record?.signatureSavedAt[slot] ?? null,
    }))
  })
  const signedCount = slots.filter(({ signature }) => signature).length
  const signatures = isArchived ? slots.filter(({ signature }) => signature) : slots
  return {
    ...item(
      key, title,
      isArchived ? `已儲存 ${signedCount} 筆簽名` : `已簽名 ${signedCount} / ${signatures.length}`,
      signedCount === signatures.length ? 'success' : 'neutral', null,
      isArchived ? [] : ESTIMATE_LABELS.map(([name, label]) => field(label, ampsText(estimate?.[name]))),
    ),
    signatures,
  }
}

const yesNo = (value: boolean | null) => (value === null ? '未填寫' : value ? '是' : '否')

/** What the applicant filled in about electricity. */
function electricityFields(electricity: Sections['electricity']): Field[] {
  if (!electricity) return present([field('用電申請資料', '尚未填寫')])
  const estimates = list(electricity.powerEstimates).map((estimate) => {
    const venue = estimate?.venueName ?? venueName(String(estimate?.venueId ?? '')) ?? '未指定場地'
    const values = ESTIMATE_LABELS.map(([name, label]) =>
      `${name === 'breakerAmps' ? '斷路器' : label}：${ampsText(estimate?.[name])}`)
    return `${venue}｜${values.join('、')}`
  })
  const equipment = list(electricity.smallEquipmentList).map((entry) => joined([
    entry?.name,
    !isBlank(entry?.quantity) && `${entry.quantity} 件`,
    !isBlank(entry?.wattage) && `${entry.wattage} W`,
    !isBlank(entry?.voltage) && `${entry.voltage} V`,
    entry?.powerSpec,
    entry?.notes,
  ]))
  return present([
    field('申請用電', yesNo(electricity.needsElectricity)),
    field('電氣人員', electricity.electricianName || '未填寫'),
    field('聯絡電話', electricity.electricianPhone || '未填寫'),
    field('預估總用電量', electricity.estimatedPowerAmps !== null ? `${electricity.estimatedPowerAmps} A` : null),
    field('最大斷路器規格', electricity.maxBreakerSpec),
    field('各場地預估用電', estimates.join('\n')),
    field('24 小時用電', yesNo(electricity.needs24Hour)),
    field('24 小時專用斷路器', yesNo(electricity.has24HourBreaker)),
    field('24 小時用電設備', electricity.equipment24Hour),
    field('戶外用電', yesNo(electricity.needsOutdoorPower)),
    field('戶外斷路器及漏電保護', yesNo(electricity.hasOutdoorBreakerAndRcd)),
    field('戶外用電設備', electricity.outdoorEquipment),
    field('僅使用小型設備', yesNo(electricity.smallEquipmentOnly)),
    field('小型設備', equipment.join('\n')),
  ])
}

const ELECTRICITY_META = new Set(['id', 'applicationId', 'createdAt', 'updatedAt'])

function hasElectricityData(electricity: Sections['electricity']): boolean {
  return electricity !== null && Object.keys(getTableColumns(schema.applicationElectricities)).some((key) => {
    if (ELECTRICITY_META.has(key)) return false
    const value = electricity[key as keyof typeof electricity]
    // These two are never null, so only "yes" says that something was filled in.
    return key === 'has24HourBreaker' || key === 'hasOutdoorBreakerAndRcd' ? value === true : !isBlank(value)
  })
}

async function powerSection(applicationId: number, { basicInfo, electricity }: Sections) {
  const db = getDb()
  const table = schema.venueOpsPowers
  const rows = await db.select().from(table).where(eq(table.applicationId, applicationId))
  await loadSignatureImages(db, 'power', rows)
  const signed = groupBy(await powerSignatureRecords(applicationId, db), (record) => `${record.venueId}:${record.sourceKey}`)
  const devices = await signableDevices(basicInfo, electricity, db)
  const estimates = list(electricity?.powerEstimates).filter(isRecord)

  const current = devices.map(({ venueId, sourceKey, title }) => {
    const ofVenue = estimates.filter((estimate) => canonicalVenueId(estimate.venueId) === venueId)
    const isOnlyDevice = devices.filter((device) => device.venueId === venueId).length === 1
    const estimate = ofVenue.find((entry) => entry.sourceKey === sourceKey)
      ?? (isOnlyDevice ? ofVenue.find((entry) => !entry.sourceKey) : undefined)
    const key = `${venueId}:${sourceKey}`
    return deviceItem(key, title, signed.get(key) ?? [], { estimate })
  })
  const currentKeys = new Set(current.map(({ id }) => id))
  const archived = [...signed].filter(([key]) => !currentKeys.has(key)).map(([key, records]) => {
    const { venueId, sourceKey } = records[0]!
    return deviceItem(key, `${venueName(venueId) ?? venueId}｜${sourceKey}（既有設備簽署）`, records, { isArchived: true })
  })
  const deviceItems = [...current, ...archived]

  let stages: ReturnType<typeof stageItems> = []
  if (rows.length > 0) {
    const hasDevices = deviceItems.length > 0
    stages = stageItems(new Map(rows.map((row) => [row.mode, row])), hasDevices ? '舊版案件簽署｜' : '')
      .filter(({ signature }) => !hasDevices || signature !== null)
  }
  const signatureCount = deviceItems.reduce((sum, { signatures }) => sum + signatures.length, 0) + stages.length
  return {
    ...section('power', '接拆電', [...deviceItems, ...stages], signatureCount),
    hasData: rows.length > 0 || deviceItems.length > 0 || hasElectricityData(electricity),
    fields: electricityFields(electricity),
  }
}

async function doorAccessSection(applicationId: number, basicInfo: BasicInfo | null) {
  const db = getDb()
  const table = schema.venueOpsDoorAccessEntries
  const rows = await db.select().from(table).where(eq(table.applicationId, applicationId))
    .orderBy(asc(table.usageDate), asc(table.venueId), asc(table.id))
  await loadSignatureImages(db, 'door', rows)
  const scheduled = new Map([...new Set(rows.map((row) => canonicalVenueId(row.venueId)))]
    .map((venueId) => [venueId, scheduledDates(basicInfo, venueId)]))
  return section('doorAccess', '開關門紀錄', rows.map((row) => {
    const date = row.usageDate
    const venueId = canonicalVenueId(row.venueId)
    const planned = scheduled.get(venueId)!.get(date)
    const isExtra = row.isExtra && !planned
    const stages: DoorAccessStage[] = isExtra ? ['extra'] : planned ?? []
    const applicant = entrySignature(row, 'applicant')
    const venueAcceptance = entrySignature(row, 'venueAcceptance')
    const isSigned = !isBlank(applicant.signature) && !isBlank(venueAcceptance.signature)
    const times = actualTimes(row)
    const hasTimes = times.actualEntryTime !== null && times.actualExitTime !== null
    const status = row.notEntered ? '未進場' : !hasTimes ? '待填時間' : isSigned ? '已完成簽署' : '待簽署'
    return {
      ...item(
        String(row.id), venueName(venueId) ?? row.venueId, status,
        isSigned && (row.notEntered || hasTimes) ? 'success' : 'warning', date, [],
      ),
      doorAccess: {
        venueId,
        date,
        weekday: weekdayLabel(date),
        isExtra,
        stages,
        stageLabel: stageLabel(stages),
        scheduledEntryTime: SCHEDULED_ENTRY_TIME,
        scheduledExitTime: SCHEDULED_EXIT_TIME,
        ...times,
        notEntered: row.notEntered,
        notEnteredReason: row.notEntered ? row.notEnteredReason : null,
      },
      signatures: [
        { label: '申請單位', signature: applicant.signature, savedAt: isoOrNull(applicant.signedAt) },
        { label: '場地驗收', signature: venueAcceptance.signature, savedAt: isoOrNull(venueAcceptance.signedAt) },
      ] satisfies Signature[],
    }
  }))
}

async function safetySection(applicationId: number) {
  const db = getDb()
  const rows = latestInspections(await inspectionRows(applicationId, db))
  await loadSignatureImages(db, 'safety', rows)
  const files = await filesById(rows.flatMap(photoFileIds), db)
  return section('safety', '安全檢查', rows.map((row) => {
    const photos = photoFileIds(row)
    const signatures = inspectionSignatures(row)
    const savedAt = signatureTimes(row)
    const label = inspectionLabel(row)
    return {
      photoFileIds: photos,
      missingPhotoFileIds: missingFileIds(photos, files),
      ...item(
        String(row.id), `${label}紀錄`, row.passed ? '檢查通過' : '待改善', row.passed ? 'success' : 'danger', isoOrNull(row.timestamp),
        [
          field('檢查階段', label),
          field('照片', `${photos.length} 張`),
          field('檢查結果', row.passed ? '通過' : '未通過'),
          field('待改善項目', joined(failedKeys(row).map((key) => CHECKLIST_LABELS[key] ?? key))),
          field('複檢日期', row.reinspectionTime && taipeiDate(row.reinspectionTime)),
          field('其他事項', row.otherNotes),
        ],
      ),
      signatures: [
        { label: '申請單位', signature: signatureOrNull(signatures.applicant), savedAt: savedAt.applicant ?? null },
        { label: '場務單位', signature: signatureOrNull(signatures.venueOps), savedAt: savedAt.venueOps ?? null },
      ] satisfies Signature[],
    }
  }))
}

async function equipmentSection(applicationId: number) {
  const db = getDb()
  const row = await borrowSheetOf(applicationId, db)
  if (!row) return section('equipment', '借用單', [])
  await loadSignatureImages(db, 'equipment', [row])
  const sheet = isRecord(row.equipmentBorrowSheet) ? row.equipmentBorrowSheet : null
  const operations = list(sheet?.operations)
  const signatures: Signature[] = [
    {
      label: '活動單位',
      signature: signatureOrNull(isBlank(sheet) ? row.applicantSignature : sheet!.signatures?.applicant),
      savedAt: sheet?.signatureSavedAt?.applicant ?? null,
    },
    {
      label: '場務單位',
      signature: signatureOrNull(sheet?.signatures?.venueOps),
      savedAt: sheet?.signatureSavedAt?.venueOps ?? null,
    },
  ]
  const history = operations.map((operation, index) => {
    const action = operation?.action === 'return' ? '歸還' : '借用'
    return `第 ${index + 1} 次${action}：${equipmentText(operation?.items) || '未記錄品項'}（${operation?.operatorName ?? '未記錄人員'}）`
  })
  const entry = {
    ...item(
      String(row.id), '設備借用單',
      row.returnCompleted ? '已完成歸還' : '尚未完成歸還', row.returnCompleted ? 'success' : 'warning',
      isoOrNull(row.returnCompletedAt ?? row.updatedAt),
      [
        field('借還紀錄', history.join('\n')),
        field('目前未歸還', equipmentText(row.items)),
        field('其他借用品項', row.otherItems),
        field('軌道燈費用', row.trackLightTotal > 0 ? amount(row.trackLightTotal) : null),
      ],
    ),
    signatures,
  }
  return {
    ...section('equipment', '借用單', [entry], operations.length),
    hasData: operations.length > 0 || entry.fields.length > 0 || row.returnCompleted
      || signatures.some(({ signature }) => signature),
  }
}

async function chargesSection(applicationId: number) {
  const table = schema.venueOpsCharges
  const rows = await getDb().select({
    action: table.action,
    records: sql<number>`COUNT(*)`.mapWith(Number),
    quantity: sql<number>`SUM(${table.quantity})`.mapWith(Number),
    amount: sql<number>`SUM(${table.total})`.mapWith(Number),
  }).from(table)
    .where(and(eq(table.applicationId, applicationId), inArray(table.action, ['purchase', 'return'])))
    .groupBy(table.action)
  const purchase = rows.find((row) => row.action === 'purchase')
  const returned = rows.find((row) => row.action === 'return')
  return {
    ...section('charges', '收費項目', [], rows.reduce((sum, row) => sum + row.records, 0)),
    chargeTotals: {
      purchaseQuantity: purchase?.quantity ?? 0,
      returnQuantity: returned?.quantity ?? 0,
      purchaseAmount: purchase?.amount ?? 0,
      returnAmount: returned?.amount ?? 0,
    },
  }
}

async function violationSection(applicationId: number) {
  const db = getDb()
  const table = schema.venueOpsViolations
  const rows = await db.select().from(table).where(eq(table.applicationId, applicationId))
    .orderBy(asc(table.issuedOn), asc(table.id))
  await loadSignatureImages(db, 'violation', rows)
  return section('violations', '違規紀錄', rows.map((row) => {
    const isContract = row.documentType === 'contract'
    const number = isContract ? row.contractNumber : row.advisoryNumber
    const signers = ([['reinspectionPerson', '維運單位'], ['representative', '申請／履約單位']] as const).map(([key, label]) => ({
      label,
      signature: signatureOrNull((row.signatures as Record<string, unknown> | null)?.[key]),
      savedAt: (row.signatureSavedAt as Record<string, string | null> | null)?.[key] ?? null,
      name: row[key],
    }))
    return {
      ...item(
        String(row.id), joined([isContract ? '履約單' : '勸導單', number], ' '),
        isContract ? '履約處置' : '勸導改善', isContract ? 'danger' : 'warning', row.issuedOn,
        [
          field('違規事項', joined([...list(row.violationItems), row.otherViolation].map(text))),
          field('事由', isContract ? plainTextOf(row.reason ?? '') : row.reason?.trim()),
          field('改善期限', row.improvementDeadline),
          field('開單人員', row.issuedBy),
          field('罰款金額', row.penaltyAmount ? amount(row.penaltyAmount) : null),
          ...signers.map(({ label, signature, name }) => (signature ? null : field(`${label}簽署人`, name))),
        ],
      ),
      signatures: signers.filter(({ signature }) => signature)
        .map(({ label, signature, savedAt }): Signature => ({ label, signature, savedAt })),
    }
  }))
}

async function anomalySection(applicationId: number) {
  const db = getDb()
  const table = schema.activityAnomalies
  const comments = schema.activityAnomalyComments
  const rows = await db.select().from(table).where(eq(table.applicationId, applicationId))
    .orderBy(asc(table.occurredOn), asc(table.occurredTime), asc(table.id))
  const commentsById = groupBy(rows.length === 0
    ? []
    : await db.select({ anomalyId: comments.activityAnomalyId, photoFileIds: comments.photoFileIds }).from(comments)
      .where(inArray(comments.activityAnomalyId, rows.map((row) => row.id))).orderBy(asc(comments.id)), (row) => row.anomalyId)
  const photosOf = (row: (typeof rows)[number]) => [...new Set([row, ...commentsById.get(row.id) ?? []]
    .flatMap(({ photoFileIds: ids }) => list<string>(ids)))]
  const files = await filesById(rows.flatMap(photosOf), db)
  return section('anomalies', '活動異常紀錄', rows.map((row) => {
    const commentCount = commentsById.get(row.id)?.length ?? 0
    const photos = photosOf(row)
    return {
      ...item(
        String(row.id), row.subject,
        commentCount > 0 ? `${commentCount} 筆處理紀錄` : '尚無處理紀錄', commentCount > 0 ? 'success' : 'warning',
        `${row.occurredOn} ${row.occurredTime.slice(0, 5)}`,
        [
          field('地點', row.location),
          field('異常內容', row.description),
          field('照片', `${photos.length} 張`),
          field('處理歷程', `${commentCount} 筆`),
        ],
      ),
      photoFileIds: photos,
      missingPhotoFileIds: missingFileIds(photos, files),
    }
  }))
}

async function meetingSection(applicationId: number) {
  const table = schema.venueOpsMeetings
  const rows = await getDb().select().from(table).where(eq(table.applicationId, applicationId))
    .orderBy(asc(table.meetingTime), asc(table.id))
  const users = await usersById(rows.map((row) => row.createdBy))
  return section('meetings', '技術會議', rows.map((row, index) => item(
    String(row.id), `第 ${index + 1} 次技術會議`,
    row.operationsFileId ? '已完成簽署' : '尚未完成', row.operationsFileId ? 'success' : 'warning', isoOrNull(row.meetingTime),
    [
      field('建立人員', users.get(row.createdBy ?? 0)?.name),
      field('已簽署技術會議紀錄', row.operationsFileId ? '已上傳' : '未上傳'),
    ],
  )))
}

/** Not for use inside a transaction: the sections are read at the same time. */
export async function caseSummary({ id }: Application) {
  const sections = (await sectionsOf([id], getDb(), ['basicInfo', 'electricity'])).get(id)!
  const charges = chargesSection(id)
  return {
    chargeTotals: (await charges).chargeTotals,
    sections: await Promise.all([
      handoverSection(id),
      powerSection(id, sections),
      doorAccessSection(id, sections.basicInfo),
      safetySection(id),
      equipmentSection(id),
      charges,
      violationSection(id),
      anomalySection(id),
      meetingSection(id),
    ]),
  }
}
