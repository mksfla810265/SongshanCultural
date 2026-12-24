import { isRecord } from '../utils/input'
import { eachDate, toDateOnly, weekday } from '../utils/taipeiTime'
import { canonicalVenueId, normalizeVenueIds } from '../utils/venueCatalog'
import { venueIdsOf, type BasicInfo } from './applicationForm'

/** The days a venue is opened and closed for an activity. No database access here. */

export const SCHEDULED_ENTRY_TIME = '08:00'
export const SCHEDULED_EXIT_TIME = '22:00'

export type DoorAccessStage = 'moveIn' | 'activity' | 'moveOut' | 'extra'

const STAGE_LABELS: Record<DoorAccessStage, string> = {
  moveIn: '進場',
  activity: '活動',
  moveOut: '退場',
  extra: '額外進退場',
}

export function stageLabel(stages: readonly DoorAccessStage[]): string {
  return stages.map((stage) => STAGE_LABELS[stage]).join('／')
}

export function weekdayLabel(date: string): string {
  return '日一二三四五六'[weekday(date)]!
}

/** Every day the application covers for the venue, in order, with what happens on it. */
export function scheduledDates(basicInfo: BasicInfo | null, venueId: string): Map<string, DoorAccessStage[]> {
  const stored = isRecord(basicInfo?.venueApplicationDates) || Array.isArray(basicInfo?.venueApplicationDates)
    ? Object.values(basicInfo.venueApplicationDates).filter(isRecord)
    : []
  let periods = stored.filter((period) => canonicalVenueId(period.venueId) === venueId)
  if (periods.length === 0 && basicInfo && normalizeVenueIds(venueIdsOf(basicInfo)).includes(venueId)) {
    periods = [{
      moveIn: { start: basicInfo.moveInStartDate, end: basicInfo.moveInEndDate },
      activity: { start: basicInfo.activityStartDate, end: basicInfo.activityEndDate },
      moveOut: { start: basicInfo.moveOutStartDate, end: basicInfo.moveOutEndDate },
    }]
  }

  const dates = new Map<string, DoorAccessStage[]>()
  for (const period of periods) {
    for (const stage of ['moveIn', 'activity', 'moveOut'] as const) {
      const start = toDateOnly(period[stage]?.start)
      const end = toDateOnly(period[stage]?.end)
      if (!start || !end) continue
      for (const date of eachDate(start, end)) {
        const stages = dates.get(date)
        if (!stages) dates.set(date, [stage])
        else if (!stages.includes(stage)) stages.push(stage)
      }
    }
  }
  return new Map([...dates].sort(([a], [b]) => (a < b ? -1 : 1)))
}
