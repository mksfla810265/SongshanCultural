export const POWER_METER_MAX_READING = 999_999
export const POWER_METER_CYCLE = POWER_METER_MAX_READING + 1

export function calculatePowerMeterUsage(startReading: number, endReading: number) {
  const usage = endReading >= startReading
    ? endReading - startReading
    : POWER_METER_CYCLE - startReading + endReading

  return Number(usage.toFixed(2))
}
