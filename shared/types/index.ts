/** User role in the venue management system */
export type Role =
  | 'applicant'
  | 'venue_ops'
  | 'security'
  | 'electrical'
  | 'business'
  | 'case_closure'
  | 'admin'

/** Application lifecycle status */
export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'completed'

/** Venue category */
export type VenueCategory = 'indoor' | 'outdoor'

/** System user */
export interface User {
  id: string
  name: string
  email: string
  role: Role
  phone: string
}

/** Contact information */
export interface Contact {
  name: string
  phone: string
  lineId: string
}

/** Personnel assignment */
export interface Personnel {
  name: string
  phone: string
  responsibility: string
}

/** Admission type for activities */
export type AdmissionType = 'free' | 'ticketed' | 'invitation'

/** Activity type classification */
export type ActivityType =
  | 'exhibition'
  | 'performance'
  | 'market'
  | 'lecture'
  | 'workshop'
  | 'filming'
  | 'ceremony'
  | 'other'

/** Basic application info submitted by applicant */
export interface BasicInfo {
  organizationName: string
  activityName: string
  venueIds: string[]
  moveInDate: string
  moveOutDate: string
  activityStartDate: string
  activityEndDate: string
  primaryContact: Contact
  secondaryContact: Contact
  activityType: ActivityType
  admissionType: AdmissionType
  activityDescription: string
  unifiedBusinessNumber: string
}

/** Venue definition */
export interface Venue {
  id: string
  name: string
  category: VenueCategory
  hasFireProtection: boolean
  hasTrackLighting: boolean
  hasAirConditioning: boolean
  maxFireExtinguishers: number
}

/** Application record */
export interface Application {
  id: string
  status: ApplicationStatus
  applicantId: string
  basicInfo: BasicInfo
  createdAt: string
  updatedAt: string
}

/** Generic API response wrapper */
export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
  error?: string
}

/** Paginated API response */
export interface PaginatedResponse<T> {
  success: boolean
  data: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}
