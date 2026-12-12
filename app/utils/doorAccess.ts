import dayjs from 'dayjs'
import { normalizeVenueId } from '~~/shared/constants/venues'
import type { BusinessVerifyVenueDates } from '~~/shared/types'

export const extraDoorAccessStageLabel = '額外進場或撤場'

const activityStages = [
  { key: 'moveIn', label: '進場' },
  { key: 'activity', label: '活動' },
  { key: 'moveOut', label: '撤場' },
] as const

const stageOrder = [...activityStages.map(stage => stage.label), extraDoorAccessStageLabel]

interface DoorAccessDate {
  date: string
  stages: string[]
  isExtra: boolean
}

interface DoorAccessTimeDraft {
  actualEntryDate: string | null
  actualExitDate: string | null
  actualEntryTime: string | null
  actualExitTime: string | null
}

export interface DoorAccessTimes extends DoorAccessTimeDraft {
  date: string
  scheduledEntryTime: string
  scheduledExitTime: string
  notEntered: boolean
}

export interface CaseClosureDoorAccessRecord extends DoorAccessDate, DoorAccessTimes {
  venueId: string
  weekday: string
  stageLabel: string
  notEnteredReason: string | null
}

export type DoorAccessApplicationPeriods = BusinessVerifyVenueDates[] | BusinessVerifyVenueDates | null

export function formatDoorAccessDate(value?: string | null) {
  return value ? value.slice(0, 10).replaceAll('-', '/') : '—'
}

export function hasSavedTimes(row: DoorAccessTimes) {
  return Boolean(!row.notEntered && row.actualEntryTime && row.actualExitTime)
}

export function isOutsideScheduledTime(row: DoorAccessTimes, draft?: DoorAccessTimeDraft) {
  const actualEntryTime = draft?.actualEntryTime ?? row.actualEntryTime
  const actualExitTime = draft?.actualExitTime ?? row.actualExitTime
  if (!actualEntryTime || !actualExitTime || (row.notEntered && !draft)) return false

  const actualEntryDate = draft?.actualEntryDate ?? row.actualEntryDate ?? row.date
  const actualExitDate = draft?.actualExitDate ?? row.actualExitDate ?? row.date
  return `${actualEntryDate} ${actualEntryTime}` < `${row.date} ${row.scheduledEntryTime}`
    || `${actualExitDate} ${actualExitTime}` > `${row.date} ${row.scheduledExitTime}`
}

export function doorAccessTimeStatus(row: DoorAccessTimes) {
  if (row.notEntered) return { label: '未進場', color: 'bg-amber-100 text-amber-800' }
  if (!hasSavedTimes(row)) return { label: '待填時間', color: 'bg-gray-100 text-gray-600' }
  if (isOutsideScheduledTime(row)) return { label: '實際時段與原申請不符', color: 'bg-rose-100 text-rose-700' }
  return { label: '時段符合', color: 'bg-teal-50 text-teal-700' }
}

export function formatDoorAccessSignatureStatus(row: DoorAccessTimes, signedCount: number, total: number) {
  if (signedCount === total) return '簽名已完成'
  if (signedCount > 0) return `簽名 ${signedCount}/${total}`
  return row.notEntered || hasSavedTimes(row) ? '待簽名' : '尚未簽名'
}

export function actualTimeLabel(row: DoorAccessTimes) {
  if (row.notEntered) return '—'
  if (!row.actualEntryTime && !row.actualExitTime) return '尚未登錄'
  const entryDate = row.actualEntryDate ?? row.date
  const exitDate = row.actualExitDate ?? row.date
  if (entryDate === row.date && exitDate === row.date) return `${row.actualEntryTime || '—'}–${row.actualExitTime || '—'}`

  const entry = row.actualEntryTime ? `${formatDoorAccessDate(entryDate)} ${row.actualEntryTime}` : '—'
  const exit = row.actualExitTime ? `${formatDoorAccessDate(exitDate)} ${row.actualExitTime}` : '—'
  return `${entry} － ${exit}`
}

function summarizeDoorAccessDates(rows: DoorAccessDate[]) {
  const scheduledRows = rows.filter(row => !row.isExtra)

  return activityStages.map(({ key, label }) => {
    const ranges: { start: string, end: string }[] = []

    for (const row of scheduledRows) {
      if (!row.stages.includes(key)) continue

      const latest = ranges.at(-1)
      if (latest && dayjs(latest.end).add(1, 'day').format('YYYY-MM-DD') === row.date) {
        latest.end = row.date
      } else {
        ranges.push({ start: row.date, end: row.date })
      }
    }

    return { key, label, ranges }
  })
}

export function doorAccessPeriods(venueId: string, rows: DoorAccessDate[], source?: DoorAccessApplicationPeriods) {
  const canonicalVenueId = normalizeVenueId(venueId)
  const periods = Array.isArray(source) ? source : (source ? [source] : [])
  const venuePeriods = periods.filter(period => typeof period?.venueId === 'string' && normalizeVenueId(period.venueId) === canonicalVenueId)

  if (venuePeriods.length === 0) {
    return [{ number: 1, stages: summarizeDoorAccessDates(rows) }]
  }

  return venuePeriods.map((period, index) => ({
    number: index + 1,
    stages: activityStages.map(({ key, label }) => {
      const start = period[key]?.start?.slice(0, 10) || ''
      const end = period[key]?.end?.slice(0, 10) || ''
      return { key, label, ranges: start || end ? [{ start, end }] : [] }
    }),
  }))
}

export function doorAccessDayPeriodLabels(date: string, periods: ReturnType<typeof doorAccessPeriods>) {
  if (periods.length < 2) return []

  return periods.flatMap(({ number, stages }) => {
    const matchingStages = stages.filter(({ ranges }) => ranges.some(({ start, end }) => start && end && date >= start && date <= end))
    return matchingStages.length ? [`時段 ${number}・${matchingStages.map(stage => stage.label).join('／')}`] : []
  })
}

export function formatDoorAccessStageLabel(stageLabel: string) {
  const labels = stageLabel.split('／').map((label) => {
    if (label === '退場') return '撤場'
    if (label === '額外進退場') return extraDoorAccessStageLabel
    return label
  })

  const stages = stageOrder.filter(label => labels.includes(label))
  const otherLabels = labels.filter(label => !stageOrder.includes(label))
  return [...stages, ...otherLabels].join('／')
}
