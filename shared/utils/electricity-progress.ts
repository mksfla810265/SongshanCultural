interface PowerEstimateProgressItem {
  breakerAmps?: number | string | null
  phaseR?: number | string | null
  phaseS?: number | string | null
  phaseT?: number | string | null
}

interface SmallEquipmentProgressItem {
  name?: string | null
  quantity?: number | string | null
  wattage?: number | string | null
  voltage?: number | string | null
}

export interface ElectricityProgressInput {
  needsElectricity?: boolean | null
  requiresElectricianAndPowerEstimates?: boolean
  requiresSelfSuppliedEquipmentSelection?: boolean
  supportsSelfSuppliedEquipment?: boolean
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
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

function hasNumber(value: unknown) {
  if (value === '' || value === null || value === undefined) return false
  const numericValue = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numericValue) && numericValue >= 0
}

function hasPositiveNumber(value: unknown) {
  if (value === '' || value === null || value === undefined) return false
  const numericValue = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numericValue) && numericValue > 0
}

export function calculateElectricityCompletionPercent(
  data: ElectricityProgressInput | null | undefined,
) {
  if (!data || typeof data.needsElectricity !== 'boolean') return 0
  if (data.needsElectricity === false) return 100

  const requiredItemStates = [
    true,
    typeof data.needs24Hour === 'boolean',
    typeof data.needsOutdoorPower === 'boolean',
  ]

  if (data.requiresElectricianAndPowerEstimates !== false) {
    requiredItemStates.push(
      hasText(data.electricianName),
      hasText(data.electricianPhone),
      hasText(data.electricianLicenseFileId),
      ...(data.powerEstimates ?? []).flatMap(item => [
        hasNumber(item.breakerAmps),
        hasNumber(item.phaseR),
        hasNumber(item.phaseS),
        hasNumber(item.phaseT),
      ]),
    )
  }

  if (data.requiresSelfSuppliedEquipmentSelection === true) {
    requiredItemStates.push(typeof data.smallEquipmentOnly === 'boolean')
  }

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

  if (data.supportsSelfSuppliedEquipment !== false && data.smallEquipmentOnly === true) {
    const equipment = data.smallEquipmentList?.length
      ? data.smallEquipmentList
      : [{}]

    equipment.forEach((item) => {
      requiredItemStates.push(
        hasText(item.name),
        hasPositiveNumber(item.quantity),
        hasPositiveNumber(item.wattage),
        hasPositiveNumber(item.voltage),
      )
    })
  }

  return Math.round(
    (requiredItemStates.filter(Boolean).length / requiredItemStates.length) * 100,
  )
}
