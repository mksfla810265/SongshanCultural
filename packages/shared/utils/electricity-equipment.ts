export interface SmallEquipmentPowerInput {
  quantity?: unknown
  wattage?: unknown
  voltage?: unknown
  powerSpec?: unknown
}

function toPositiveNumber(value: unknown) {
  if (value === '' || value === null || value === undefined) return null

  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) && number > 0 ? number : null
}

export function calculateSmallEquipmentAmps(item: SmallEquipmentPowerInput) {
  const quantity = toPositiveNumber(item.quantity)
  const { wattage, voltage } = resolveSmallEquipmentPower(item)

  if (quantity === null || wattage === null || voltage === null) return null

  return (quantity * wattage) / voltage
}

export function resolveSmallEquipmentPower(item: SmallEquipmentPowerInput) {
  const legacySpec = typeof item.powerSpec === 'string' ? item.powerSpec : ''
  const legacyWattage = legacySpec.match(/(\d+(?:\.\d+)?)\s*w\b/i)
  const legacyVoltage = legacySpec.match(/(\d+(?:\.\d+)?)\s*v\b/i)

  return {
    wattage: toPositiveNumber(item.wattage)
      ?? toPositiveNumber(legacyWattage?.[1]),
    voltage: toPositiveNumber(item.voltage)
      ?? toPositiveNumber(legacyVoltage?.[1]),
  }
}

export function calculateSmallEquipmentTotalAmps(items: SmallEquipmentPowerInput[]) {
  return items.reduce(
    (total, item) => total + (calculateSmallEquipmentAmps(item) ?? 0),
    0,
  )
}

export function formatAmps(value: number) {
  return new Intl.NumberFormat('zh-TW', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value)
}
