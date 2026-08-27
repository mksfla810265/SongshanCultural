export interface FireIsolationProgressInput {
  needsFireIsolation?: boolean | null
  siteManager?: {
    name?: string | null
    phone?: string | null
  } | null
  isolationSchedules?: FireIsolationScheduleInput[] | null
  /** Legacy single-period fields kept for old application records. */
  isolationStartTime?: string | null
  isolationEndTime?: string | null
  hasWoodwork?: 'yes' | 'no' | '' | null
  woodworkFloorProtection?: boolean | null
  hasSmokeEffects?: 'yes' | 'no' | '' | null
  smokeEffectFireExtinguisher?: boolean | null
  safetyResponsibility?: boolean | null
}

export interface FireIsolationPeriodInput {
  startTime?: string | null
  endTime?: string | null
}

export interface FireIsolationScheduleInput {
  venueId?: string | null
  venueName?: string | null
  periods?: FireIsolationPeriodInput[] | null
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

function hasYesNoSelection(value: unknown) {
  return value === 'yes' || value === 'no'
}

export function isAvailableFireIsolationDateTime(value: unknown) {
  if (typeof value !== 'string') return false

  const trimmedValue = value.trim()
  const localDateTimeMatch = trimmedValue.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/,
  )

  let hour: number
  let minute: number
  if (localDateTimeMatch) {
    const year = Number(localDateTimeMatch[1])
    const month = Number(localDateTimeMatch[2])
    const day = Number(localDateTimeMatch[3])
    hour = Number(localDateTimeMatch[4])
    minute = Number(localDateTimeMatch[5])
    const parsedLocal = new Date(year, month - 1, day, hour, minute)
    if (
      parsedLocal.getFullYear() !== year
      || parsedLocal.getMonth() !== month - 1
      || parsedLocal.getDate() !== day
      || parsedLocal.getHours() !== hour
      || parsedLocal.getMinutes() !== minute
    ) return false
  } else {
    const date = new Date(trimmedValue)
    if (Number.isNaN(date.getTime())) return false
    hour = date.getHours()
    minute = date.getMinutes()
  }

  if (minute !== 0 && minute !== 30) return false
  return (hour >= 7 && hour <= 22) || (hour === 23 && minute === 0)
}

export function isFireIsolationPeriodComplete(period: FireIsolationPeriodInput | null | undefined) {
  if (!period) return false

  return isAvailableFireIsolationDateTime(period.startTime)
    && isAvailableFireIsolationDateTime(period.endTime)
    && String(period.endTime) > String(period.startTime)
}

export function areFireIsolationSchedulesComplete(value: unknown) {
  const periodStates = fireIsolationPeriodCompletionStates(value)
  return periodStates.length > 0 && periodStates.every(Boolean)
}

function fireIsolationPeriodCompletionStates(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return [false]

  const venueIds = new Set<string>()
  const periodStates: boolean[] = []

  value.forEach((schedule) => {
    if (!schedule || typeof schedule !== 'object') {
      periodStates.push(false)
      return
    }

    const typedSchedule = schedule as FireIsolationScheduleInput
    const venueId = typedSchedule.venueId?.trim() ?? ''
    const venueValid = hasText(venueId) && !venueIds.has(venueId)
    if (venueValid) venueIds.add(venueId)

    if (!Array.isArray(typedSchedule.periods) || typedSchedule.periods.length === 0) {
      periodStates.push(false)
      return
    }

    const schedulePeriodStates = typedSchedule.periods
      .map(period => venueValid && isFireIsolationPeriodComplete(period))

    const sortedPeriods = typedSchedule.periods
      .map((period, periodIndex) => ({ ...period, periodIndex }))
      .filter(period => schedulePeriodStates[period.periodIndex])
      .sort((first, second) => String(first.startTime).localeCompare(String(second.startTime)))

    sortedPeriods.forEach((period, periodIndex) => {
      const overlapsPrevious = sortedPeriods
        .slice(0, periodIndex)
        .some(previous => String(period.startTime) < String(previous.endTime))
      if (overlapsPrevious) schedulePeriodStates[period.periodIndex] = false
    })

    periodStates.push(...schedulePeriodStates)
  })

  return periodStates
}

export function calculateFireIsolationCompletionPercent(
  data: FireIsolationProgressInput | null | undefined,
) {
  if (!data || typeof data.needsFireIsolation !== 'boolean') return 0
  if (data.needsFireIsolation === false) return 100

  const hasCurrentSchedules = Array.isArray(data.isolationSchedules) && data.isolationSchedules.length > 0
  const isolationPeriodStates = hasCurrentSchedules
    ? fireIsolationPeriodCompletionStates(data.isolationSchedules)
    : [
        isAvailableFireIsolationDateTime(data.isolationStartTime)
        && isAvailableFireIsolationDateTime(data.isolationEndTime)
        && String(data.isolationEndTime) > String(data.isolationStartTime),
      ]

  const requiredItemStates = [
    true,
    hasText(data.siteManager?.name),
    hasText(data.siteManager?.phone),
    ...isolationPeriodStates,
    hasYesNoSelection(data.hasWoodwork),
    hasYesNoSelection(data.hasSmokeEffects),
    data.safetyResponsibility === true,
  ]

  if (data.hasWoodwork === 'yes') {
    requiredItemStates.push(data.woodworkFloorProtection === true)
  }

  if (data.hasSmokeEffects === 'yes') {
    requiredItemStates.push(data.smokeEffectFireExtinguisher === true)
  }

  const completedRequired = requiredItemStates.filter(Boolean).length

  return Math.round((completedRequired / requiredItemStates.length) * 100)
}
