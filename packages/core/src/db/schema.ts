/**
 * Database schema, written from the Laravel migrations (VMS-API
 * database/migrations) and checked against a database those migrations built:
 * `npm run db:compare -w @vms/core` (scripts/compare-schema.ts).
 *
 * drizzle-kit pull/push cannot read MariaDB correctly, so this file is the
 * source of truth. Change it, then `npm run db:generate -w @vms/core`.
 *
 * Names follow Laravel's conventions on purpose ({table}_{columns}_index /
 * _unique / _foreign): later migrations drop or alter keys by name, and the
 * existing database carries these names.
 *
 * Laravel-only tables (migrations, cache, cache_locks, jobs, job_batches,
 * failed_jobs, sessions) are not part of the application and are left out.
 * The Laravel migrations are frozen: schema changes are made here only.
 */
import {
  bigint,
  boolean,
  date,
  decimal,
  foreignKey,
  index,
  int,
  longtext,
  mysqlEnum,
  mysqlTable,
  smallint,
  text,
  time,
  tinyint,
  unique,
  varchar,
} from 'drizzle-orm/mysql-core'
import { sql } from 'drizzle-orm'
import { json, taipeiDatetime, taipeiTimestamp } from './columns.ts'

// ---------------------------------------------------------------------------
// Column helpers mirroring Laravel's Blueprint
// ---------------------------------------------------------------------------

/** $table->id(): BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY */
const id = () => bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey()

/** $table->foreignId() / unsignedBigInteger(): BIGINT UNSIGNED */
const unsignedBigint = (name: string) => bigint(name, { mode: 'number', unsigned: true })

/** $table->string(): VARCHAR(255) unless a length is given */
const string = (name: string, length = 255) => varchar(name, { length })

const unsignedInt = (name: string) => int(name, { unsigned: true })

/** $table->timestamps(): nullable created_at / updated_at */
const timestamps = () => ({
  createdAt: taipeiTimestamp('created_at'),
  updatedAt: taipeiTimestamp('updated_at'),
})

/**
 * $table->foreign(): Laravel leaves ON UPDATE unset, which MariaDB records as
 * RESTRICT. Drizzle would write NO ACTION (same behaviour in InnoDB), so set
 * it explicitly to keep the structure identical to the existing database.
 */
const foreign = (config: Parameters<typeof foreignKey>[0]) => foreignKey(config).onUpdate('restrict')

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export const USER_ROLES = [
  'applicant',
  'operations_manager',
  'operations_staff',
  'venue_ops',
  'security',
  'electrical',
  'business_staff',
  'admin',
] as const

export const users = mysqlTable('users', {
  id: id(),
  name: string('name').notNull(),
  account: string('account').notNull().unique('users_account_unique'),
  email: string('email').unique('users_email_unique'),
  password: string('password').notNull(),
  phone: string('phone', 20),
  role: mysqlEnum('role', USER_ROLES).notNull().default('applicant'),
  roles: json<string[]>('roles'),
  failedLoginAttempts: tinyint('failed_login_attempts', { unsigned: true }).notNull().default(0),
  lockedUntil: taipeiTimestamp('locked_until'),
  isActive: boolean('is_active').notNull().default(true),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  ...timestamps(),
}, (t) => [
  index('users_role_index').on(t.role),
])

/**
 * Login sessions (Node only; Laravel never reads this table). The cookie holds
 * a random token and only its SHA-256 is stored, so a leaked table does not
 * hand out live sessions.
 */
export const userSessions = mysqlTable('user_sessions', {
  id: string('id', 64).primaryKey(), // sha256(token), hex
  userId: unsignedBigint('user_id').notNull(),
  ipAddress: string('ip_address', 45),
  userAgent: string('user_agent'),
  expiresAt: taipeiTimestamp('expires_at').notNull(),
  createdAt: taipeiTimestamp('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (t) => [
  index('user_sessions_expires_at_index').on(t.expiresAt),
  foreign({ name: 'user_sessions_user_id_foreign', columns: [t.userId], foreignColumns: [users.id] }).onDelete('cascade'),
])

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------

export const APPLICATION_STATUSES = ['draft', 'submitted', 'reviewing', 'approved', 'rejected', 'closed'] as const

export const applications = mysqlTable('applications', {
  id: id(),
  applicantId: unsignedBigint('applicant_id').notNull(),
  status: mysqlEnum('status', APPLICATION_STATUSES).notNull().default('draft'),
  completionStatus: json<Record<string, boolean>>('completion_status'),
  submittedAt: taipeiTimestamp('submitted_at'),
  formReopenedAt: taipeiTimestamp('form_reopened_at'),
  formReopenedBy: unsignedBigint('form_reopened_by'),
  editableSections: json('editable_sections'),
  editableBlocks: json('editable_blocks'),
  businessVerifiedAt: taipeiTimestamp('business_verified_at'),
  coordinationMeetingAt: taipeiDatetime('coordination_meeting_at'),
  coordinationMeetingSetBy: unsignedBigint('coordination_meeting_set_by'),
  coordinationMeetingSetAt: taipeiTimestamp('coordination_meeting_set_at'),
  createdBy: unsignedBigint('created_by'),
  ...timestamps(),
}, (t) => [
  index('applications_status_index').on(t.status),
  index('applications_applicant_id_status_index').on(t.applicantId, t.status),
  foreign({ name: 'applications_applicant_id_foreign', columns: [t.applicantId], foreignColumns: [users.id] }).onDelete('cascade'),
  foreign({ name: 'applications_form_reopened_by_foreign', columns: [t.formReopenedBy], foreignColumns: [users.id] }).onDelete('set null'),
  foreign({ name: 'applications_coordination_meeting_set_by_foreign', columns: [t.coordinationMeetingSetBy], foreignColumns: [users.id] }).onDelete('set null'),
  foreign({ name: 'applications_created_by_foreign', columns: [t.createdBy], foreignColumns: [users.id] }).onDelete('set null'),
])

export const applicationAssignments = mysqlTable('application_assignments', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull(),
  department: mysqlEnum('department', ['operations', 'business']).notNull(),
  assigneeId: unsignedBigint('assignee_id').notNull(),
  assignedBy: unsignedBigint('assigned_by'),
  assignedAt: taipeiTimestamp('assigned_at'),
  ...timestamps(),
}, (t) => [
  index('application_assignments_department_index').on(t.department),
  unique('app_assignments_app_dept_assignee_unique').on(t.applicationId, t.department, t.assigneeId),
  index('application_assignments_department_assignee_id_index').on(t.department, t.assigneeId),
  foreign({ name: 'application_assignments_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
  foreign({ name: 'application_assignments_assignee_id_foreign', columns: [t.assigneeId], foreignColumns: [users.id] }).onDelete('cascade'),
  foreign({ name: 'application_assignments_assigned_by_foreign', columns: [t.assignedBy], foreignColumns: [users.id] }).onDelete('set null'),
])

// ---------------------------------------------------------------------------
// Application sections (1:1 with applications)
// ---------------------------------------------------------------------------

export const applicationBasicInfos = mysqlTable('application_basic_infos', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('application_basic_infos_application_id_unique'),
  organizationName: string('organization_name'),
  activityName: string('activity_name'),
  venueIds: json<string[]>('venue_ids'),
  moveInStartDate: date('move_in_start_date', { mode: 'string' }),
  moveInEndDate: date('move_in_end_date', { mode: 'string' }),
  activityStartDate: date('activity_start_date', { mode: 'string' }),
  activityEndDate: date('activity_end_date', { mode: 'string' }),
  moveOutStartDate: date('move_out_start_date', { mode: 'string' }),
  moveOutEndDate: date('move_out_end_date', { mode: 'string' }),
  elseDate: longtext('else_date'),
  venueApplicationDates: json('venue_application_dates'),
  primaryContact: json('primary_contact'),
  phoneList: json('phone_list'),
  secondaryContact: json('secondary_contact'),
  businessContacts: json('business_contacts'),
  businessAttachmentFileIds: json<string[]>('business_attachment_file_ids'),
  activityType: string('activity_type'),
  admissionType: string('admission_type'),
  activityDescription: text('activity_description'),
  unifiedBusinessNumber: string('unified_business_number', 8),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'application_basic_infos_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const applicationVenueLayouts = mysqlTable('application_venue_layouts', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('application_venue_layouts_application_id_unique'),
  floorPlanFileId: string('floor_plan_file_id'),
  elevationPlanFileId: string('elevation_plan_file_id'),
  safetyChecklist: json('safety_checklist'),
  hasEntranceDisplay: string('has_entrance_display', 8),
  entranceDisplayFileId: string('entrance_display_file_id'),
  securitySensorAware: boolean('security_sensor_aware').notNull().default(false),
  hasQueuingPlan: string('has_queuing_plan', 8),
  estimatedDailyAttendance: unsignedInt('estimated_daily_attendance'),
  queuingPlanFileId: string('queuing_plan_file_id'),
  queuingAwayFromWarehouse5: boolean('queuing_away_from_warehouse5').notNull().default(false),
  outdoorMarket: json('outdoor_market'),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'application_venue_layouts_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const applicationPersonnels = mysqlTable('application_personnels', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('application_personnels_application_id_unique'),
  personnel: json('personnel'),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'application_personnels_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const applicationInsurances = mysqlTable('application_insurances', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('application_insurances_application_id_unique'),
  policyFileId: string('policy_file_id'),
  confirmedAmountAndLocation: boolean('confirmed_amount_and_location').notNull().default(false),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'application_insurances_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const applicationActivityFlows = mysqlTable('application_activity_flows', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('application_activity_flows_application_id_unique'),
  flowFileId: string('flow_file_id'),
  hasLargeItems: string('has_large_items', 8),
  largeItemRouteExplained: boolean('large_item_route_explained').notNull().default(false),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'application_activity_flows_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const applicationElectricities = mysqlTable('application_electricities', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('application_electricities_application_id_unique'),
  needsElectricity: boolean('needs_electricity'),
  electricianName: string('electrician_name'),
  electricianPhone: string('electrician_phone', 20),
  electricianLicenseFileId: string('electrician_license_file_id'),
  estimatedPowerAmps: unsignedInt('estimated_power_amps'),
  maxBreakerSpec: string('max_breaker_spec'),
  phaseR: unsignedInt('phase_r'),
  phaseS: unsignedInt('phase_s'),
  phaseT: unsignedInt('phase_t'),
  powerEstimates: json('power_estimates'),
  needs24Hour: boolean('needs_24_hour'),
  has24HourBreaker: boolean('has_24_hour_breaker').notNull().default(false),
  equipment24Hour: text('equipment_24_hour'),
  needsOutdoorPower: boolean('needs_outdoor_power'),
  hasOutdoorBreakerAndRcd: boolean('has_outdoor_breaker_and_rcd').notNull().default(false),
  outdoorEquipment: text('outdoor_equipment'),
  smallEquipmentOnly: boolean('small_equipment_only'),
  smallEquipmentList: json('small_equipment_list'),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'application_electricities_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const applicationVehicles = mysqlTable('application_vehicles', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('application_vehicles_application_id_unique'),
  needsVehicleAccess: boolean('needs_vehicle_access'),
  vehicleRules: json('vehicle_rules'),
  licensePlates: json('license_plates'),
  vehicleEntryTime: string('vehicle_entry_time', 16),
  vehicleMoveBefore10am: boolean('vehicle_move_before_10am').notNull().default(false),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'application_vehicles_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const applicationFireProtections = mysqlTable('application_fire_protections', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('application_fire_protections_application_id_unique'),
  activityName: string('activity_name'),
  activityLocation: string('activity_location'),
  evacuationPlanFileId: string('evacuation_plan_file_id'),
  fireExtinguisherPlacement: boolean('fire_extinguisher_placement').notNull().default(false),
  minFireExtinguishers: unsignedInt('min_fire_extinguishers'),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'application_fire_protections_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const applicationFireIsolations = mysqlTable('application_fire_isolations', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('application_fire_isolations_application_id_unique'),
  needsFireIsolation: boolean('needs_fire_isolation'),
  activityName: string('activity_name'),
  activityLocation: string('activity_location'),
  siteManager: json('site_manager'),
  isolationSchedules: json('isolation_schedules'),
  isolationStartTime: taipeiDatetime('isolation_start_time'),
  isolationEndTime: taipeiDatetime('isolation_end_time'),
  reasons: json('reasons'),
  hasWoodwork: string('has_woodwork', 8),
  woodworkFloorProtection: boolean('woodwork_floor_protection').notNull().default(false),
  hasSmokeEffects: string('has_smoke_effects', 8),
  smokeEffectFireExtinguisher: boolean('smoke_effect_fire_extinguisher').notNull().default(false),
  safetyResponsibility: boolean('safety_responsibility').notNull().default(false),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'application_fire_isolations_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const applicationOutdoors = mysqlTable('application_outdoors', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('application_outdoors_application_id_unique'),
  hasOutdoorInstallations: string('has_outdoor_installations', 8),
  outdoorDescriptionFileId: string('outdoor_description_file_id'),
  outdoorCanvasIsBreathable: boolean('outdoor_canvas_is_breathable').notNull().default(false),
  hasOutdoorTent: string('has_outdoor_tent', 8),
  tentPermitScreenshotFileId: string('tent_permit_screenshot_file_id'),
  tentPermitDocumentFileId: string('tent_permit_document_file_id'),
  heightOver2m: string('height_over_2m', 8),
  structuralSafetyCertFileId: string('structural_safety_cert_file_id'),
  typhoonCooperation: boolean('typhoon_cooperation').notNull().default(false),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'application_outdoors_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const applicationInspections = mysqlTable('application_inspections', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('application_inspections_application_id_unique'),
  venueHandoverTime: taipeiDatetime('venue_handover_time'),
  outdoorHandoverTime: taipeiDatetime('outdoor_handover_time'),
  equipmentPickupTime: taipeiDatetime('equipment_pickup_time'),
  powerConnectionTime: taipeiDatetime('power_connection_time'),
  networkConnectionTime: taipeiDatetime('network_connection_time'),
  safetyInspectionTime: taipeiDatetime('safety_inspection_time'),
  networkDisconnectTime: taipeiDatetime('network_disconnect_time'),
  powerDisconnectTime: taipeiDatetime('power_disconnect_time'),
  equipmentReturnTime: taipeiDatetime('equipment_return_time'),
  venueReturnTime: taipeiDatetime('venue_return_time'),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'application_inspections_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

// rules / regulations / faqs: sections stored as one JSON document each
function genericSection(table: 'application_rules' | 'application_regulations' | 'application_faqs') {
  return mysqlTable(table, {
    id: id(),
    applicationId: unsignedBigint('application_id').notNull().unique(`${table}_application_id_unique`),
    data: json('data'),
    ...timestamps(),
  }, (t) => [
    foreign({ name: `${table}_application_id_foreign`, columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
  ])
}

export const applicationRules = genericSection('application_rules')
export const applicationRegulations = genericSection('application_regulations')
export const applicationFaqs = genericSection('application_faqs')

export const activityEquipmentBorrowSheets = mysqlTable('activity_equipment_borrow_sheets', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('activity_equipment_borrow_sheets_application_id_unique'),
  items: json('items'),
  equipmentBorrowSheet: json('equipment_borrow_sheet'),
  otherItems: text('other_items'),
  trackLightCount: unsignedInt('track_light_count').notNull().default(0),
  trackLightUnitPrice: unsignedInt('track_light_unit_price').notNull().default(0),
  trackLightTotal: unsignedInt('track_light_total').notNull().default(0),
  applicantSignature: longtext('applicant_signature'),
  returnCompleted: boolean('return_completed').notNull().default(false),
  returnCompletedAt: taipeiDatetime('return_completed_at'),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'activity_equipment_borrow_sheets_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

// ---------------------------------------------------------------------------
// Venue operations
// ---------------------------------------------------------------------------

export const venueOpsHandovers = mysqlTable('venue_ops_handovers', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull(),
  venueId: string('venue_id'),
  mode: mysqlEnum('mode', ['handover', 'return']).notNull(),
  venueItemsConfirmed: boolean('venue_items_confirmed').notNull().default(false),
  cleanupConfirmed: boolean('cleanup_confirmed').notNull().default(false),
  otherNotes: text('other_notes'),
  equipmentHandoverSheet: json('equipment_handover_sheet'),
  timestamp: taipeiDatetime('timestamp'),
  applicantSignature: longtext('applicant_signature'),
  venueOpsSignature: longtext('venue_ops_signature'),
  ...timestamps(),
}, (t) => [
  index('venue_ops_handovers_venue_id_index').on(t.venueId),
  index('venue_ops_handovers_application_id_mode_index').on(t.applicationId, t.mode),
  foreign({ name: 'venue_ops_handovers_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const venueOpsPowers = mysqlTable('venue_ops_powers', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull(),
  mode: mysqlEnum('mode', ['connect', 'disconnect', 'shared']).notNull(),
  electricianName: string('electrician_name'),
  electricianPhone: string('electrician_phone', 20),
  phaseR: unsignedInt('phase_r'),
  phaseS: unsignedInt('phase_s'),
  phaseT: unsignedInt('phase_t'),
  needs24Hour: boolean('needs_24_hour').notNull().default(false),
  needsOutdoor: boolean('needs_outdoor').notNull().default(false),
  electricianSignature: longtext('electrician_signature'),
  facilitySignature: longtext('facility_signature'),
  applicantSignature: longtext('applicant_signature'),
  managementSignature: longtext('management_signature'),
  signatureSavedAt: json('signature_saved_at'),
  timestamp: taipeiDatetime('timestamp'),
  ...timestamps(),
}, (t) => [
  unique('venue_ops_powers_application_id_mode_unique').on(t.applicationId, t.mode),
  foreign({ name: 'venue_ops_powers_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const venueOpsSafeties = mysqlTable('venue_ops_safeties', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull(),
  passed: boolean('passed').notNull().default(false),
  failureReasons: json('failure_reasons'),
  reinspectionTime: taipeiDatetime('reinspection_time'),
  otherNotes: text('other_notes'),
  applicantSignature: longtext('applicant_signature'),
  timestamp: taipeiDatetime('timestamp'),
  ...timestamps(),
}, (t) => [
  index('venue_ops_safeties_application_id_index').on(t.applicationId),
  foreign({ name: 'venue_ops_safeties_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const venueOpsCharges = mysqlTable('venue_ops_charges', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull(),
  action: string('action').notNull().default('purchase'),
  quantity: unsignedInt('quantity').notNull(),
  unitPrice: unsignedInt('unit_price').notNull().default(500),
  total: unsignedInt('total').notNull(),
  timestamp: taipeiDatetime('timestamp'),
  ...timestamps(),
}, (t) => [
  index('venue_ops_charges_application_id_action_index').on(t.applicationId, t.action),
  foreign({ name: 'venue_ops_charges_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const venueOpsViolations = mysqlTable('venue_ops_violations', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull(),
  documentType: string('document_type').notNull(),
  advisoryNumber: string('advisory_number').unique('venue_ops_violations_advisory_number_unique'),
  contractNumber: string('contract_number').unique('venue_ops_violations_contract_number_unique'),
  issuedOn: date('issued_on', { mode: 'string' }).notNull(),
  improvementDeadline: date('improvement_deadline', { mode: 'string' }),
  reason: text('reason').notNull(),
  violationItems: json('violation_items'),
  otherViolation: text('other_violation'),
  issuedBy: string('issued_by').notNull(),
  description: text('description'),
  reinspectionPerson: string('reinspection_person'),
  representative: string('representative'),
  operationsInitialReviewer: string('operations_initial_reviewer'),
  signatures: json('signatures'),
  signatureSaved: json('signature_saved'),
  signatureSavedAt: json('signature_saved_at'),
  penaltyAmount: unsignedBigint('penalty_amount'),
  ...timestamps(),
}, (t) => [
  index('violations_app_type_date_idx').on(t.applicationId, t.documentType, t.issuedOn),
  foreign({ name: 'venue_ops_violations_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
])

export const venueOpsMeetings = mysqlTable('venue_ops_meetings', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull(),
  meetingTime: taipeiDatetime('meeting_time').notNull(),
  operationsFileId: string('operations_file_id'),
  createdBy: unsignedBigint('created_by'),
  ...timestamps(),
}, (t) => [
  index('venue_ops_meetings_operations_file_id_index').on(t.operationsFileId),
  index('venue_ops_meetings_application_id_created_at_index').on(t.applicationId, t.createdAt),
  foreign({ name: 'venue_ops_meetings_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
  foreign({ name: 'venue_ops_meetings_created_by_foreign', columns: [t.createdBy], foreignColumns: [users.id] }).onDelete('set null'),
])

export const venueOpsDoorAccessEntries = mysqlTable('venue_ops_door_access_entries', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull(),
  venueId: string('venue_id').notNull(),
  usageDate: date('usage_date', { mode: 'string' }).notNull(),
  isExtra: boolean('is_extra').notNull().default(false),
  actualEntryDate: date('actual_entry_date', { mode: 'string' }),
  actualEntryTime: string('actual_entry_time', 5),
  actualExitDate: date('actual_exit_date', { mode: 'string' }),
  actualExitTime: string('actual_exit_time', 5),
  notEntered: boolean('not_entered').notNull().default(false),
  notEnteredReason: text('not_entered_reason'),
  applicantSignature: longtext('applicant_signature'),
  venueAcceptanceSignature: longtext('venue_acceptance_signature'),
  applicantSignedAt: taipeiTimestamp('applicant_signed_at'),
  venueAcceptanceSignedAt: taipeiTimestamp('venue_acceptance_signed_at'),
  notEnteredApplicantSignature: longtext('not_entered_applicant_signature'),
  notEnteredVenueAcceptanceSignature: longtext('not_entered_venue_acceptance_signature'),
  notEnteredApplicantSignedAt: taipeiTimestamp('not_entered_applicant_signed_at'),
  notEnteredVenueAcceptanceSignedAt: taipeiTimestamp('not_entered_venue_acceptance_signed_at'),
  createdBy: unsignedBigint('created_by'),
  updatedBy: unsignedBigint('updated_by'),
  ...timestamps(),
}, (t) => [
  unique('door_access_entries_app_venue_date_unique').on(t.applicationId, t.venueId, t.usageDate),
  index('door_access_entries_app_date_idx').on(t.applicationId, t.usageDate),
  foreign({ name: 'venue_ops_door_access_entries_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
  foreign({ name: 'venue_ops_door_access_entries_created_by_foreign', columns: [t.createdBy], foreignColumns: [users.id] }).onDelete('set null'),
  foreign({ name: 'venue_ops_door_access_entries_updated_by_foreign', columns: [t.updatedBy], foreignColumns: [users.id] }).onDelete('set null'),
])

export const venueOpsSchedules = mysqlTable('venue_ops_schedules', {
  id: id(),
  date: date('date', { mode: 'string' }).notNull(),
  data: json('data').notNull(),
  ...timestamps(),
}, (t) => [
  index('venue_ops_schedules_date_index').on(t.date),
  unique('venue_ops_schedules_date_unique').on(t.date),
])

export const venueOpsHandoverGroups = mysqlTable('venue_ops_handover_groups', {
  id: id(),
  handoverDate: date('handover_date', { mode: 'string' }).notNull(),
  title: string('title').notNull(),
  createdBy: unsignedBigint('created_by'),
  ...timestamps(),
}, (t) => [
  index('venue_ops_handover_groups_handover_date_index').on(t.handoverDate),
  index('venue_ops_handover_groups_date_created_idx').on(t.handoverDate, t.createdAt),
  foreign({ name: 'venue_ops_handover_groups_created_by_foreign', columns: [t.createdBy], foreignColumns: [users.id] }).onDelete('set null'),
])

export const venueOpsHandoverMessages = mysqlTable('venue_ops_handover_messages', {
  id: id(),
  venueOpsHandoverGroupId: unsignedBigint('venue_ops_handover_group_id').notNull(),
  message: text('message'),
  photoFileIds: json<string[]>('photo_file_ids'),
  createdBy: unsignedBigint('created_by'),
  ...timestamps(),
}, (t) => [
  index('venue_ops_handover_messages_group_created_idx').on(t.venueOpsHandoverGroupId, t.createdAt),
  foreign({ name: 'venue_ops_handover_messages_venue_ops_handover_group_id_foreign', columns: [t.venueOpsHandoverGroupId], foreignColumns: [venueOpsHandoverGroups.id] }).onDelete('cascade'),
  foreign({ name: 'venue_ops_handover_messages_created_by_foreign', columns: [t.createdBy], foreignColumns: [users.id] }).onDelete('set null'),
])

// ---------------------------------------------------------------------------
// Venue catalogue
// ---------------------------------------------------------------------------

export const venueEquipmentItems = mysqlTable('venue_equipment_items', {
  id: id(),
  sourceVenueName: string('source_venue_name').notNull(),
  venueIds: json<string[]>('venue_ids'),
  equipmentName: string('equipment_name').notNull(),
  dimensions: string('dimensions'),
  quantity: unsignedInt('quantity').notNull().default(0),
  unit: string('unit', 32),
  sortOrder: unsignedInt('sort_order').notNull().default(0),
  ...timestamps(),
}, (t) => [
  index('venue_equipment_items_source_venue_name_index').on(t.sourceVenueName),
  index('venue_equipment_items_sort_order_index').on(t.sortOrder),
])

export const venuePowerSupplies = mysqlTable('venue_power_supplies', {
  id: id(),
  venueId: string('venue_id').notNull(),
  sourceKey: string('source_key', 80).notNull(),
  sourceVenueName: string('source_venue_name').notNull(),
  equipmentType: string('equipment_type', 40).notNull(),
  equipmentName: string('equipment_name').notNull(),
  supplyLabel: string('supply_label').notNull(),
  voltage: string('voltage'),
  specification: string('specification'),
  maxAvailablePower: string('max_available_power'),
  connector: string('connector'),
  dimensions: string('dimensions'),
  notes: text('notes'),
  sourceDocument: string('source_document').notNull(),
  sourcePage: smallint('source_page', { unsigned: true }).notNull(),
  sortOrder: unsignedInt('sort_order').notNull().default(0),
  ...timestamps(),
}, (t) => [
  index('venue_power_supplies_venue_id_index').on(t.venueId),
  unique('venue_power_supplies_venue_id_source_key_unique').on(t.venueId, t.sourceKey),
  index('venue_power_supplies_venue_id_sort_order_index').on(t.venueId, t.sortOrder),
])

// ---------------------------------------------------------------------------
// Security, electrical
// ---------------------------------------------------------------------------

export const securityPersonnel = mysqlTable('security_personnel', {
  id: id(),
  venueId: string('venue_id').notNull(),
  name: string('name').notNull(),
  phone: string('phone', 20),
  shift: string('shift'),
  isActive: boolean('is_active').notNull().default(true),
  ...timestamps(),
}, (t) => [
  index('security_personnel_venue_id_index').on(t.venueId),
])

export const securityDoorConfirms = mysqlTable('security_door_confirms', {
  id: id(),
  venueId: string('venue_id').notNull(),
  personnelName: string('personnel_name').notNull(),
  action: mysqlEnum('action', ['open', 'close']).notNull(),
  approved: boolean('approved').notNull().default(true),
  timestamp: taipeiDatetime('timestamp').notNull(),
  applicantSignature: longtext('applicant_signature'),
  ...timestamps(),
}, (t) => [
  index('security_door_confirms_venue_id_index').on(t.venueId),
])

export const securityHandoverSchedules = mysqlTable('security_handover_schedules', {
  id: id(),
  date: date('date', { mode: 'string' }).notNull().unique('security_handover_schedules_date_unique'),
  data: json('data').notNull(),
  ...timestamps(),
})

export const electricalPonds = mysqlTable('electrical_ponds', {
  id: id(),
  date: date('date', { mode: 'string' }).notNull().unique('electrical_ponds_date_unique'),
  // Laravel casts 'decimal:2' and returns a string; so does Drizzle's decimal.
  waterLevel: decimal('water_level', { precision: 6, scale: 2 }).notNull(),
  replenished: boolean('replenished').notNull().default(false),
  notes: text('notes'),
  ...timestamps(),
})

export const electricalPowerUsages = mysqlTable('electrical_power_usages', {
  id: id(),
  date: date('date', { mode: 'string' }).notNull().unique('electrical_power_usages_date_unique'),
  kwh: decimal('kwh', { precision: 12, scale: 2 }).notNull(),
  notes: text('notes'),
  ...timestamps(),
})

export const electricalMetricHistories = mysqlTable('electrical_metric_histories', {
  id: id(),
  metricType: string('metric_type', 32).notNull(),
  recordId: unsignedBigint('record_id').notNull(),
  recordDate: date('record_date', { mode: 'string' }).notNull(),
  operation: mysqlEnum('operation', ['created', 'updated']).notNull(),
  values: json('values').notNull(),
  filledBy: unsignedBigint('filled_by'),
  filledByName: string('filled_by_name'),
  filledByEmail: string('filled_by_email'),
  ipAddress: string('ip_address', 45),
  userAgent: string('user_agent'),
  ...timestamps(),
}, (t) => [
  index('electrical_metric_histories_record_date_index').on(t.recordDate),
  index('electrical_metric_histories_metric_type_record_id_index').on(t.metricType, t.recordId),
  foreign({ name: 'electrical_metric_histories_filled_by_foreign', columns: [t.filledBy], foreignColumns: [users.id] }).onDelete('set null'),
])

// ---------------------------------------------------------------------------
// Case closure
// ---------------------------------------------------------------------------

export const caseClosures = mysqlTable('case_closures', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull().unique('case_closures_application_id_unique'),
  status: string('status'),
  actualUsageTime: json('actual_usage_time'),
  additionalAcTime: json('additional_ac_time'),
  extraGarbageBags: json('extra_garbage_bags'),
  violations: json('violations'),
  evaluationNotes: text('evaluation_notes'),
  applicantSignature: longtext('applicant_signature'),
  applicantSignedAt: taipeiDatetime('applicant_signed_at'),
  timestamp: taipeiDatetime('timestamp'),
  statusOverriddenAt: taipeiTimestamp('status_overridden_at'),
  statusOverriddenBy: unsignedBigint('status_overridden_by'),
  attachmentsPurgedAt: taipeiTimestamp('attachments_purged_at'),
  ...timestamps(),
}, (t) => [
  index('case_closures_status_index').on(t.status),
  index('case_closures_attachments_purged_at_index').on(t.attachmentsPurgedAt),
  foreign({ name: 'case_closures_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
  foreign({ name: 'case_closures_status_overridden_by_foreign', columns: [t.statusOverriddenBy], foreignColumns: [users.id] }).onDelete('set null'),
])

export const caseClosureApprovals = mysqlTable('case_closure_approvals', {
  id: id(),
  caseClosureId: unsignedBigint('case_closure_id').notNull(),
  level: mysqlEnum('level', ['operations', 'accounting', 'executive']).notNull(),
  approved: boolean('approved').notNull().default(false),
  approver: string('approver'),
  comment: text('comment'),
  timestamp: taipeiDatetime('timestamp'),
  ...timestamps(),
}, (t) => [
  unique('case_closure_approvals_case_closure_id_level_unique').on(t.caseClosureId, t.level),
  foreign({ name: 'case_closure_approvals_case_closure_id_foreign', columns: [t.caseClosureId], foreignColumns: [caseClosures.id] }).onDelete('cascade'),
])

// ---------------------------------------------------------------------------
// Files, signatures, mail, audit
// ---------------------------------------------------------------------------

export const uploadedFiles = mysqlTable('uploaded_files', {
  id: string('id').primaryKey(), // file_xxx
  filename: string('filename').notNull(),
  mimeType: string('mime_type').notNull(),
  size: unsignedBigint('size').notNull(),
  path: string('path').notNull(),
  uploadedBy: unsignedBigint('uploaded_by'),
  uploadedAt: taipeiTimestamp('uploaded_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  ...timestamps(),
  // Set when the stored bytes are deleted (retention); the row is kept so
  // records can still show which attachment was there. Replaces Laravel's
  // "file missing on disk" check.
  purgedAt: taipeiTimestamp('purged_at'),
}, (t) => [
  foreign({ name: 'uploaded_files_uploaded_by_foreign', columns: [t.uploadedBy], foreignColumns: [users.id] }).onDelete('set null'),
])

export const signatures = mysqlTable('signatures', {
  id: string('id').primaryKey(), // sig_xxx
  context: string('context'),
  applicationId: unsignedBigint('application_id'),
  path: string('path').notNull(),
  signedBy: unsignedBigint('signed_by'),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'signatures_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('set null'),
  foreign({ name: 'signatures_signed_by_foreign', columns: [t.signedBy], foreignColumns: [users.id] }).onDelete('set null'),
])

export const emailLogs = mysqlTable('email_logs', {
  id: id(),
  to: json<string[]>('to').notNull(),
  subject: string('subject').notNull(),
  body: longtext('body').notNull(),
  attachments: json<string[]>('attachments'),
  sentBy: unsignedBigint('sent_by'),
  sentAt: taipeiDatetime('sent_at').notNull(),
  ...timestamps(),
}, (t) => [
  foreign({ name: 'email_logs_sent_by_foreign', columns: [t.sentBy], foreignColumns: [users.id] }).onDelete('set null'),
])

export const auditLogs = mysqlTable('audit_logs', {
  id: id(),
  action: string('action').notNull(),
  resource: string('resource'),
  metadata: json('metadata'),
  userId: unsignedBigint('user_id'),
  ipAddress: string('ip_address', 45),
  userAgent: string('user_agent'),
  eventTime: taipeiDatetime('event_time').notNull(),
  ...timestamps(),
}, (t) => [
  index('audit_logs_action_index').on(t.action),
  index('audit_logs_resource_index').on(t.resource),
  foreign({ name: 'audit_logs_user_id_foreign', columns: [t.userId], foreignColumns: [users.id] }).onDelete('set null'),
])

// ---------------------------------------------------------------------------
// Activity anomalies, visitor counts
// ---------------------------------------------------------------------------

export const activityAnomalies = mysqlTable('activity_anomalies', {
  id: id(),
  applicationId: unsignedBigint('application_id').notNull(),
  occurredOn: date('occurred_on', { mode: 'string' }).notNull(),
  occurredTime: time('occurred_time').notNull(),
  subject: string('subject').notNull().default('未命名異常'),
  location: string('location').notNull(),
  description: text('description').notNull(),
  photoFileIds: json<string[]>('photo_file_ids'),
  createdBy: unsignedBigint('created_by'),
  ...timestamps(),
}, (t) => [
  index('activity_anomalies_application_id_occurred_on_index').on(t.applicationId, t.occurredOn),
  foreign({ name: 'activity_anomalies_application_id_foreign', columns: [t.applicationId], foreignColumns: [applications.id] }).onDelete('cascade'),
  foreign({ name: 'activity_anomalies_created_by_foreign', columns: [t.createdBy], foreignColumns: [users.id] }).onDelete('set null'),
])

export const activityAnomalyComments = mysqlTable('activity_anomaly_comments', {
  id: id(),
  activityAnomalyId: unsignedBigint('activity_anomaly_id').notNull(),
  message: text('message'),
  photoFileIds: json<string[]>('photo_file_ids'),
  createdBy: unsignedBigint('created_by'),
  ...timestamps(),
}, (t) => [
  index('activity_anomaly_comments_activity_anomaly_id_created_at_index').on(t.activityAnomalyId, t.createdAt),
  foreign({ name: 'activity_anomaly_comments_activity_anomaly_id_foreign', columns: [t.activityAnomalyId], foreignColumns: [activityAnomalies.id] }).onDelete('cascade'),
  foreign({ name: 'activity_anomaly_comments_created_by_foreign', columns: [t.createdBy], foreignColumns: [users.id] }).onDelete('set null'),
])

export const visitorCounts = mysqlTable('visitor_counts', {
  id: id(),
  date: date('date', { mode: 'string' }).notNull().unique('visitor_counts_date_unique'),
  totalCount: unsignedInt('total_count').notNull(),
  notes: text('notes'),
  ...timestamps(),
})
