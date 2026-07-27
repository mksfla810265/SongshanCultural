export const vehicleRuleKeys = [
  'unloadingRouteHours',
  'daytimeTemporaryZoneHours',
  'advanceVehicleRegistration',
  'temporaryVehicleChangeProcedure',
  'vehicleWeightAndSpeedLimits',
  'engineOffAndParkingLimit',
  'violationPenalty',
  'vehicleManagementGuidelines',
] as const

export interface VehicleProgressInput {
  needsVehicleAccess?: boolean | null
  vehicleRules?: Partial<Record<typeof vehicleRuleKeys[number], boolean>> | null
  licensePlates?: Array<{
    plateNumber?: string | null
    name?: string | null
  } | string | null> | null
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

function normalizePlateEntry(item: VehicleProgressInput['licensePlates'][number]) {
  if (typeof item === 'string') {
    return { plateNumber: item, name: '' }
  }

  return {
    plateNumber: item?.plateNumber ?? '',
    name: item?.name ?? '',
  }
}

export function calculateVehicleCompletionPercent(data: VehicleProgressInput | null | undefined) {
  if (!data || Object.keys(data).length === 0) return 0

  if (typeof data.needsVehicleAccess !== 'boolean') return 0
  if (data.needsVehicleAccess === false) return 100

  const rawPlates = Array.isArray(data.licensePlates) ? data.licensePlates : []
  const plates = rawPlates.length > 0
    ? rawPlates.map(normalizePlateEntry)
    : [{ plateNumber: '', name: '' }]

  const total = 1 + vehicleRuleKeys.length + (plates.length * 2)
  const completedRules = vehicleRuleKeys.filter(key => data.vehicleRules?.[key] === true).length
  const completedPlates = plates.reduce((count, item) => {
    return count
      + (hasText(item.plateNumber) ? 1 : 0)
      + (hasText(item.name) ? 1 : 0)
  }, 0)

  return Math.round(((1 + completedRules + completedPlates) / total) * 100)
}
