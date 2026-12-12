export type PowerSignatureMode = 'connect' | 'disconnect' | 'shared'
export type PowerSignatureKey = 'electricianSignature' | 'facilitySignature' | 'applicantSignature' | 'managementSignature'

export interface PowerSignatureDevice {
  venueId: string
  sourceKey: string
}

export interface PowerRecord {
  id: string | number
  mode: PowerSignatureMode
  venueId?: string | null
  sourceKey?: string | null
  electricianSignature?: string | null
  facilitySignature?: string | null
  applicantSignature?: string | null
  managementSignature?: string | null
  signatureSavedAt?: Partial<Record<PowerSignatureKey, string | null>> | null
}

export const powerSignatureSlots = [
  { id: 'connect-electrician', mode: 'connect', key: 'electricianSignature', label: '申請單位的接電檢核人' },
  { id: 'connect-facility', mode: 'connect', key: 'facilitySignature', label: '園區設備承商接電檢核人' },
  { id: 'disconnect-electrician', mode: 'disconnect', key: 'electricianSignature', label: '申請單位的拆電檢核人' },
  { id: 'disconnect-facility', mode: 'disconnect', key: 'facilitySignature', label: '園區設備承商拆電檢核人' },
  { id: 'shared-applicant', mode: 'shared', key: 'applicantSignature', label: '申請單位' },
  { id: 'shared-management', mode: 'shared', key: 'managementSignature', label: '場務單位' },
] as const

export type PowerSignatureSlot = typeof powerSignatureSlots[number]

export interface PowerSignatureInput {
  slot: PowerSignatureSlot
  signature: string
}

const signedAtFormatter = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

export function formatPowerSignedAt(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : signedAtFormatter.format(date)
}

export function powerRecordsForDevice(records: PowerRecord[], device: PowerSignatureDevice) {
  return records.filter(record => record.venueId === device.venueId && record.sourceKey === device.sourceKey)
}

export function legacyPowerRecords(records: PowerRecord[]) {
  return records.filter(record => !record.venueId && !record.sourceKey)
}

export function hasPowerSignatures(records: PowerRecord[]) {
  return records.some(record => powerSignatureSlots.some(slot => slot.mode === record.mode && record[slot.key]))
}

export function powerSignatureDevices(records: PowerRecord[]): PowerSignatureDevice[] {
  const devices = new Map<string, PowerSignatureDevice>()
  for (const { venueId, sourceKey } of records) {
    if (venueId && sourceKey) devices.set(`${venueId}:${sourceKey}`, { venueId, sourceKey })
  }
  return [...devices.values()]
}
