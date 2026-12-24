export interface CoordinationMeetingFile {
  id: string
  fileId?: string
  name?: string | null
  filename?: string | null
  size?: number | null
  mimeType?: string | null
  missing?: boolean
}

export interface CoordinationMeetingRecord {
  id: string
  meetingAt?: string | null
  operationsFile?: CoordinationMeetingFile | null
  status?: 'completed' | 'awaiting_signature' | string
}
