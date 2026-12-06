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

export type DoorAccessApplicationPeriods = BusinessVerifyVenueDates[] | BusinessVerifyVenueDates | null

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
