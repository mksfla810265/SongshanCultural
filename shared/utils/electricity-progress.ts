interface PowerEstimateProgressItem {
  estimatedPowerAmps?: number | string | null
}

interface SmallEquipmentProgressItem {
  name?: string | null
  quantity?: number | string | null
  powerSpec?: string | null
  dimensions?: string | null
}

export interface ElectricityProgressInput {
  needsElectricity?: boolean | null
  electricianName?: string | null
  electricianPhone?: string | null
  electricianLicenseFileId?: string | null
  powerEstimates?: PowerEstimateProgressItem[] | null
  needs24Hour?: boolean | null
  has24HourBreaker?: boolean | null
  equipment24Hour?: string | null
  needsOutdoorPower?: boolean | null
  hasOutdoorBreakerAndRCD?: boolean | null
  outdoorEquipment?: string | null
  smallEquipmentOnly?: boolean | null
  smallEquipmentList?: SmallEquipmentProgressItem[] | null
  cableFixedToWall?: boolean | null
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

function hasNumber(value: unknown) {
  if (value === '' || value === null || value === undefined) return false
  const numericValue = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numericValue) && numericValue >= 0
}

export function calculateElectricityCompletionPercent(
  data: ElectricityProgressInput | null | undefined,
) {
  if (!data || typeof data.needsElectricity !== 'boolean') return 0
  if (data.needsElectricity === false) return 100

  const requiredItemStates = [
    true,
    hasText(data.electricianName),
    hasText(data.electricianPhone),
    hasText(data.electricianLicenseFileId),
    ...(data.powerEstimates ?? []).map(item => hasNumber(item.estimatedPowerAmps)),
    data.cableFixedToWall === true,
  ]

  if (data.needs24Hour === true) {
    requiredItemStates.push(
      data.has24HourBreaker === true,
      hasText(data.equipment24Hour),
    )
  }

  if (data.needsOutdoorPower === true) {
    requiredItemStates.push(
      data.hasOutdoorBreakerAndRCD === true,
      hasText(data.outdoorEquipment),
    )
  }

  if (data.smallEquipmentOnly === true) {
    const equipment = data.smallEquipmentList?.length
      ? data.smallEquipmentList
      : [{}]

    equipment.forEach((item) => {
      requiredItemStates.push(
        hasText(item.name),
        hasNumber(item.quantity),
        hasText(item.powerSpec),
        hasText(item.dimensions),
      )
    })
  }

  return Math.round(
    (requiredItemStates.filter(Boolean).length / requiredItemStates.length) * 100,
  )
}
