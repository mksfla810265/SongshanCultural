export interface FireIsolationProgressInput {
  needsFireIsolation?: boolean | null
  siteManager?: {
    name?: string | null
    phone?: string | null
  } | null
  isolationStartTime?: string | null
  isolationEndTime?: string | null
  hasWoodwork?: 'yes' | 'no' | '' | null
  woodworkFloorProtection?: boolean | null
  hasSmokeEffects?: 'yes' | 'no' | '' | null
  smokeEffectFireExtinguisher?: boolean | null
  safetyResponsibility?: boolean | null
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
    /^\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/,
  )

  let hour: number
  let minute: number
  if (localDateTimeMatch) {
    hour = Number(localDateTimeMatch[1])
    minute = Number(localDateTimeMatch[2])
  } else {
    const date = new Date(trimmedValue)
    if (Number.isNaN(date.getTime())) return false
    hour = date.getHours()
    minute = date.getMinutes()
  }

  return (hour >= 7 && hour <= 22) || (hour === 23 && minute === 0)
}

export function calculateFireIsolationCompletionPercent(
  data: FireIsolationProgressInput | null | undefined,
) {
  if (!data || typeof data.needsFireIsolation !== 'boolean') return 0
  if (data.needsFireIsolation === false) return 100

  const requiredItemStates = [
    true,
    hasText(data.siteManager?.name),
    hasText(data.siteManager?.phone),
    isAvailableFireIsolationDateTime(data.isolationStartTime),
    isAvailableFireIsolationDateTime(data.isolationEndTime),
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
