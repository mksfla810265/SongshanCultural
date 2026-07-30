import { normalizeVenueId } from '../constants/venues'

export const venueLayoutSafetyChecklistKeys = [
  'equipmentUnobstructed',
  'coveredPartitionSmokeDetector',
  'emergencyEquipmentConfigured',
  'flameRetardantMaterials',
  'escapeRoutesClear',
] as const

export interface VenueLayoutProgressInput {
  floorPlanFileId?: string | null
  safetyChecklist?: Partial<Record<typeof venueLayoutSafetyChecklistKeys[number], boolean>> | null
  hasEntranceDisplay?: 'yes' | 'no' | '' | null
  entranceDisplayFileId?: string | null
  securitySensorAware?: boolean | null
  hasQueuingPlan?: 'yes' | 'no' | '' | null
  estimatedDailyAttendance?: number | string | null
  queuingPlanFileId?: string | null
  queuingAwayFromWarehouse5?: boolean | null
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

function hasYesNoSelection(value: unknown) {
  return value === 'yes' || value === 'no'
}

function hasPositiveInteger(value: unknown) {
  if (value === '' || value === null || value === undefined) return false
  const numericValue = typeof value === 'number' ? value : Number(value)
  return Number.isInteger(numericValue) && numericValue > 0
}

export function requiresVenueLayoutSafetyChecklist(venueIds: readonly string[] | null | undefined) {
  return (venueIds ?? []).some((rawVenueId) => {
    const venueId = normalizeVenueId(rawVenueId)
    return venueId.startsWith('warehouse')
      || venueId === 'multi-function-hall'
      || venueId.startsWith('north-')
      || venueId.startsWith('south-')
  })
}

export function calculateVenueLayoutCompletionPercent(
  data: VenueLayoutProgressInput | null | undefined,
  venueIds: readonly string[] | null | undefined,
) {
  if (!data || Object.keys(data).length === 0) return 0

  const baseRequiredItemStates = [
    hasText(data.floorPlanFileId),
  ]

  if (requiresVenueLayoutSafetyChecklist(venueIds)) {
    baseRequiredItemStates.push(
      ...venueLayoutSafetyChecklistKeys.map(
        key => data.safetyChecklist?.[key] === true,
      ),
    )
  }

  baseRequiredItemStates.push(
    hasYesNoSelection(data.hasEntranceDisplay),
    hasYesNoSelection(data.hasQueuingPlan),
  )

  const entranceRequiresAdditionalItems = data.hasEntranceDisplay === 'yes'
  const queuingRequiresAdditionalItems = data.hasQueuingPlan === 'yes'
  const totalRequired = baseRequiredItemStates.length
    + (Number(entranceRequiresAdditionalItems) * 2)
    + (Number(queuingRequiresAdditionalItems) * 3)

  let completedRequired = baseRequiredItemStates.filter(Boolean).length

  if (entranceRequiresAdditionalItems) {
    if (hasText(data.entranceDisplayFileId)) completedRequired += 1
    if (data.securitySensorAware === true) completedRequired += 1
  }

  if (queuingRequiresAdditionalItems) {
    if (hasPositiveInteger(data.estimatedDailyAttendance)) completedRequired += 1
    if (hasText(data.queuingPlanFileId)) completedRequired += 1
    if (data.queuingAwayFromWarehouse5 === true) completedRequired += 1
  }

  return Math.round((completedRequired / totalRequired) * 100)
}
