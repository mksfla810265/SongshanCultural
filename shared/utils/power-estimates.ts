import { normalizeVenueId } from '../constants/venues'

export interface DeviceEstimate {
  key?: string | null
  venueId?: string | null
  venueName?: string | null
  sourceKey?: string | null
  breakerAmps?: number | null
  phaseR?: number | null
  phaseS?: number | null
  phaseT?: number | null
}

export interface PowerDeviceGroup {
  venueId: string
  venueName?: string
  supplies?: Array<{ sourceKey: string, connector?: string | null, maxAvailablePower?: string | null }>
}

export function isLargeAmericanPowerConnector(connector?: string | null) {
  return connector?.trim() === '大美規快速接頭'
}

export function deviceLabel(index: number) {
  return `第${['一', '二', '三', '四'][index] ?? index + 1}電源供應設備`
}

export function buildDeviceEstimates(groups: PowerDeviceGroup[], saved: DeviceEstimate[]) {
  return groups.flatMap((group) => {
    const venueId = normalizeVenueId(group.venueId)
    const supplies = (group.supplies ?? []).filter(supply => isLargeAmericanPowerConnector(supply.connector))
    const existing = saved.filter(s => normalizeVenueId(s.venueId ?? '') === venueId)
    const legacy = existing.find(s => !s.sourceKey)
    const devices = supplies.map((supply, index) => {
      const item = existing.find(s => s.sourceKey === supply.sourceKey)
        ?? (supplies.length === 1 ? legacy : undefined)
      return {
        key: `${venueId}:${supply.sourceKey}`,
        venueId,
        venueName: group.venueName ?? item?.venueName ?? venueId,
        sourceKey: supply.sourceKey as string | null,
        breakerAmps: item?.breakerAmps ?? null,
        phaseR: item?.phaseR ?? null,
        phaseS: item?.phaseS ?? null,
        phaseT: item?.phaseT ?? null,
        label: deviceLabel(index),
      }
    })
    // Retain unresolved legacy data and estimates for devices removed from the catalog.
    const unresolved = existing.filter(item =>
      item.sourceKey
        ? !supplies.some(s => s.sourceKey === item.sourceKey)
        : supplies.length !== 1 && [item.breakerAmps, item.phaseR, item.phaseS, item.phaseT].some(v => v != null),
    ).map(item => ({
      key: `${venueId}:${item.sourceKey ?? 'legacy'}`,
      venueId,
      venueName: group.venueName ?? item.venueName ?? venueId,
      sourceKey: item.sourceKey ?? null,
      breakerAmps: item.breakerAmps ?? null,
      phaseR: item.phaseR ?? null,
      phaseS: item.phaseS ?? null,
      phaseT: item.phaseT ?? null,
      label: '舊場地預估，尚未指定設備',
    }))
    return [...devices, ...unresolved]
  })
}
