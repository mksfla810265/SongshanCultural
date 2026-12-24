import type { InspectionForm } from '../schemas/inspection.schema'

export interface ApplicationSupplement {
  inspection?: Partial<Record<keyof InspectionForm, string | null>> | null
  faq?: {
    specialRequests?: string | null
    systemFeedback?: string | null
  } | null
}
