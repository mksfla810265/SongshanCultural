export interface ApplicationWorkflowActor {
  id: string
  name: string
}

export type ApplicationWorkflowEventType =
  | 'initial_opened'
  | 'submitted'
  | 'revision_reopened'
  | 'approved'
  | 'approval_revoked'
  | 'unknown'

export interface ApplicationWorkflowEvent {
  id: string
  type: ApplicationWorkflowEventType | string
  title: string
  description: string
  occurredAt?: string | null
  revisionNumber: number
  blocks: string[]
  actor?: ApplicationWorkflowActor | null
}

export interface ApplicationWorkflowHistory {
  applicationId: string
  currentStatus: string
  currentStatusLabel: string
  currentRevision: number
  currentRevisionLabel: string
  events: ApplicationWorkflowEvent[]
}
