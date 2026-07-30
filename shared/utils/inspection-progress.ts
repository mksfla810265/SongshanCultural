export const inspectionRequiredTimeKeys = [
  'venueHandoverTime',
  'equipmentPickupTime',
  'powerConnectionTime',
  'networkConnectionTime',
  'safetyInspectionTime',
  'networkDisconnectTime',
  'powerDisconnectTime',
  'equipmentReturnTime',
  'venueReturnTime',
] as const

export interface InspectionProgressInput {
  venueHandoverTime?: string | null
  outdoorHandoverTime?: string | null
  equipmentPickupTime?: string | null
  powerConnectionTime?: string | null
  networkConnectionTime?: string | null
  adPublishTime?: string | null
  safetyInspectionTime?: string | null
  networkDisconnectTime?: string | null
  powerDisconnectTime?: string | null
  adUnpublishTime?: string | null
  equipmentReturnTime?: string | null
  venueReturnTime?: string | null
}

export interface InspectionProgressOptions {
  hasOutdoor?: boolean
  hasAdSlot?: boolean
}

export function isHalfHourDateTime(value: unknown) {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:(?:00|30)(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(value.trim())
}

export function calculateInspectionCompletionPercent(
  data: InspectionProgressInput | null | undefined,
  options: InspectionProgressOptions = {},
) {
  if (!data || Object.keys(data).length === 0) return 0

  const requiredKeys: Array<keyof InspectionProgressInput> = [
    ...inspectionRequiredTimeKeys,
  ]

  if (options.hasOutdoor) {
    requiredKeys.push('outdoorHandoverTime')
  }
  if (options.hasAdSlot) {
    requiredKeys.push('adPublishTime', 'adUnpublishTime')
  }

  const completedRequired = requiredKeys.filter(key => isHalfHourDateTime(data[key])).length

  return Math.round((completedRequired / requiredKeys.length) * 100)
}
