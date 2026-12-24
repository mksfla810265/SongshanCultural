/** User role in the venue management system */
export type Role =
  | 'applicant'
  | 'operations_manager'
  | 'operations_staff'
  | 'venue_ops'
  | 'security'
  | 'electrical'
  | 'business_staff'
  | 'admin'

/** Application lifecycle status */
export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'reviewing'
  | 'approved'
  | 'rejected'
  | 'closed'

/** Venue category */
export type VenueCategory = 'indoor' | 'outdoor'

/** System user */
export interface User {
  id: string
  name: string
  account: string
  email?: string | null
  role: Role
  mustChangePassword?: boolean
  roles?: Role[]
  phone?: string | null
}

/** Contact information */
export interface Contact {
  name: string
  phone: string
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
  moveInStartDate: string
  moveInEndDate: string
  activityStartDate: string
  activityEndDate: string
  moveOutStartDate: string
  moveOutEndDate: string
  primaryContact: Contact
  companyPhone: string
  secondaryContacts?: Contact[]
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
  businessVerifiedAt?: string
  basicInfo: BasicInfo
  createdAt: string
  updatedAt: string
}

export interface DailyActivityOverviewSummary {
  date: string
  activityCount: number
  venueCount: number
}

export interface DailyActivityOverview extends DailyActivityOverviewSummary {
  activities: Array<{
    id: string
    activityName: string | null
    organizationName: string | null
    status: ApplicationStatus
    venues: Array<{
      venueId: string
      venueName: string | null
      moveIn: { start: string | null, end: string | null }
      activity: { start: string | null, end: string | null }
      moveOut: { start: string | null, end: string | null }
    }>
  }>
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

/** Business verify date range */
export interface BusinessVerifyDateRange {
  start: string
  end: string
}

/** Business verify per-venue date ranges */
export interface BusinessVerifyVenueDates {
  venueId: string
  venueName?: string
  moveIn: BusinessVerifyDateRange
  activity: BusinessVerifyDateRange
  moveOut: BusinessVerifyDateRange
  other?: string
}

/** Business verify contact group */
export interface BusinessVerifyContact {
  name: string
  phone: string
}

/** Request payload for POST /admin/business/verify */
export interface BusinessVerifyRequest {
  applicationId?: string
  activityName: string
  venueApplicationDates: BusinessVerifyVenueDates[]
  applicationDates: {
    moveIn: BusinessVerifyDateRange
    activity: BusinessVerifyDateRange
    moveOut: BusinessVerifyDateRange
    other?: string
  }
  organizationName: string
  businessNumber: string
  businessContacts: BusinessVerifyContact[]
  responsiblePerson: string
  activityFormat: string
  venueIds: string[]
  venueNames?: string[]
  attachmentFileIds?: string[]
  /** @deprecated Final approval is controlled by operations. */
  approved?: boolean
  approvedAt?: string
}

/** Response payload for POST /admin/business/verify */
export interface BusinessVerifyResponse {
  applicationId: string
  status: string
  message: string
  approvedAt?: string | null
  verifiedAt?: string
}
