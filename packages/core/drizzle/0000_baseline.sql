CREATE TABLE `activity_anomalies` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`occurred_on` date NOT NULL,
	`occurred_time` time NOT NULL,
	`subject` varchar(255) NOT NULL DEFAULT '未命名異常',
	`location` varchar(255) NOT NULL,
	`description` text NOT NULL,
	`photo_file_ids` json,
	`created_by` bigint unsigned,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `activity_anomalies_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `activity_anomaly_comments` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`activity_anomaly_id` bigint unsigned NOT NULL,
	`message` text,
	`photo_file_ids` json,
	`created_by` bigint unsigned,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `activity_anomaly_comments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `activity_equipment_borrow_sheets` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`items` json,
	`equipment_borrow_sheet` json,
	`other_items` text,
	`track_light_count` int unsigned NOT NULL DEFAULT 0,
	`track_light_unit_price` int unsigned NOT NULL DEFAULT 0,
	`track_light_total` int unsigned NOT NULL DEFAULT 0,
	`applicant_signature` longtext,
	`return_completed` boolean NOT NULL DEFAULT false,
	`return_completed_at` datetime,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `activity_equipment_borrow_sheets_id` PRIMARY KEY(`id`),
	CONSTRAINT `activity_equipment_borrow_sheets_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_activity_flows` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`flow_file_id` varchar(255),
	`has_large_items` varchar(8),
	`large_item_route_explained` boolean NOT NULL DEFAULT false,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_activity_flows_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_activity_flows_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_assignments` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`department` enum('operations','business') NOT NULL,
	`assignee_id` bigint unsigned NOT NULL,
	`assigned_by` bigint unsigned,
	`assigned_at` timestamp,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_assignments_id` PRIMARY KEY(`id`),
	CONSTRAINT `app_assignments_app_dept_assignee_unique` UNIQUE(`application_id`,`department`,`assignee_id`)
);
--> statement-breakpoint
CREATE TABLE `application_basic_infos` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`organization_name` varchar(255),
	`activity_name` varchar(255),
	`venue_ids` json,
	`move_in_start_date` date,
	`move_in_end_date` date,
	`activity_start_date` date,
	`activity_end_date` date,
	`move_out_start_date` date,
	`move_out_end_date` date,
	`else_date` longtext,
	`venue_application_dates` json,
	`primary_contact` json,
	`phone_list` json,
	`secondary_contact` json,
	`business_contacts` json,
	`business_attachment_file_ids` json,
	`activity_type` varchar(255),
	`admission_type` varchar(255),
	`activity_description` text,
	`unified_business_number` varchar(8),
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_basic_infos_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_basic_infos_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_electricities` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`needs_electricity` boolean,
	`electrician_name` varchar(255),
	`electrician_phone` varchar(20),
	`electrician_license_file_id` varchar(255),
	`estimated_power_amps` int unsigned,
	`max_breaker_spec` varchar(255),
	`phase_r` int unsigned,
	`phase_s` int unsigned,
	`phase_t` int unsigned,
	`power_estimates` json,
	`needs_24_hour` boolean,
	`has_24_hour_breaker` boolean NOT NULL DEFAULT false,
	`equipment_24_hour` text,
	`needs_outdoor_power` boolean,
	`has_outdoor_breaker_and_rcd` boolean NOT NULL DEFAULT false,
	`outdoor_equipment` text,
	`small_equipment_only` boolean,
	`small_equipment_list` json,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_electricities_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_electricities_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_faqs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`data` json,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_faqs_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_faqs_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_fire_isolations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`needs_fire_isolation` boolean,
	`activity_name` varchar(255),
	`activity_location` varchar(255),
	`site_manager` json,
	`isolation_schedules` json,
	`isolation_start_time` datetime,
	`isolation_end_time` datetime,
	`reasons` json,
	`has_woodwork` varchar(8),
	`woodwork_floor_protection` boolean NOT NULL DEFAULT false,
	`has_smoke_effects` varchar(8),
	`smoke_effect_fire_extinguisher` boolean NOT NULL DEFAULT false,
	`safety_responsibility` boolean NOT NULL DEFAULT false,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_fire_isolations_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_fire_isolations_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_fire_protections` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`activity_name` varchar(255),
	`activity_location` varchar(255),
	`evacuation_plan_file_id` varchar(255),
	`fire_extinguisher_placement` boolean NOT NULL DEFAULT false,
	`min_fire_extinguishers` int unsigned,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_fire_protections_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_fire_protections_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_inspections` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`venue_handover_time` datetime,
	`outdoor_handover_time` datetime,
	`equipment_pickup_time` datetime,
	`power_connection_time` datetime,
	`network_connection_time` datetime,
	`safety_inspection_time` datetime,
	`network_disconnect_time` datetime,
	`power_disconnect_time` datetime,
	`equipment_return_time` datetime,
	`venue_return_time` datetime,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_inspections_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_inspections_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_insurances` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`policy_file_id` varchar(255),
	`confirmed_amount_and_location` boolean NOT NULL DEFAULT false,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_insurances_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_insurances_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_outdoors` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`has_outdoor_installations` varchar(8),
	`outdoor_description_file_id` varchar(255),
	`outdoor_canvas_is_breathable` boolean NOT NULL DEFAULT false,
	`has_outdoor_tent` varchar(8),
	`tent_permit_screenshot_file_id` varchar(255),
	`tent_permit_document_file_id` varchar(255),
	`height_over_2m` varchar(8),
	`structural_safety_cert_file_id` varchar(255),
	`typhoon_cooperation` boolean NOT NULL DEFAULT false,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_outdoors_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_outdoors_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_personnels` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`personnel` json,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_personnels_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_personnels_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_regulations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`data` json,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_regulations_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_regulations_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_rules` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`data` json,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_rules_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_rules_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_vehicles` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`needs_vehicle_access` boolean,
	`vehicle_rules` json,
	`license_plates` json,
	`vehicle_entry_time` varchar(16),
	`vehicle_move_before_10am` boolean NOT NULL DEFAULT false,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_vehicles_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_vehicles_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `application_venue_layouts` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`floor_plan_file_id` varchar(255),
	`elevation_plan_file_id` varchar(255),
	`safety_checklist` json,
	`has_entrance_display` varchar(8),
	`entrance_display_file_id` varchar(255),
	`security_sensor_aware` boolean NOT NULL DEFAULT false,
	`has_queuing_plan` varchar(8),
	`estimated_daily_attendance` int unsigned,
	`queuing_plan_file_id` varchar(255),
	`queuing_away_from_warehouse5` boolean NOT NULL DEFAULT false,
	`outdoor_market` json,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `application_venue_layouts_id` PRIMARY KEY(`id`),
	CONSTRAINT `application_venue_layouts_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `applications` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`applicant_id` bigint unsigned NOT NULL,
	`status` enum('draft','submitted','reviewing','approved','rejected','closed') NOT NULL DEFAULT 'draft',
	`completion_status` json,
	`submitted_at` timestamp,
	`form_reopened_at` timestamp,
	`form_reopened_by` bigint unsigned,
	`editable_sections` json,
	`editable_blocks` json,
	`business_verified_at` timestamp,
	`coordination_meeting_at` datetime,
	`coordination_meeting_set_by` bigint unsigned,
	`coordination_meeting_set_at` timestamp,
	`created_by` bigint unsigned,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `applications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`action` varchar(255) NOT NULL,
	`resource` varchar(255),
	`metadata` json,
	`user_id` bigint unsigned,
	`ip_address` varchar(45),
	`user_agent` varchar(255),
	`event_time` datetime NOT NULL,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `case_closure_approvals` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`case_closure_id` bigint unsigned NOT NULL,
	`level` enum('operations','accounting','executive') NOT NULL,
	`approved` boolean NOT NULL DEFAULT false,
	`approver` varchar(255),
	`comment` text,
	`timestamp` datetime,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `case_closure_approvals_id` PRIMARY KEY(`id`),
	CONSTRAINT `case_closure_approvals_case_closure_id_level_unique` UNIQUE(`case_closure_id`,`level`)
);
--> statement-breakpoint
CREATE TABLE `case_closures` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`status` varchar(255),
	`actual_usage_time` json,
	`additional_ac_time` json,
	`extra_garbage_bags` json,
	`violations` json,
	`evaluation_notes` text,
	`applicant_signature` longtext,
	`applicant_signed_at` datetime,
	`timestamp` datetime,
	`status_overridden_at` timestamp,
	`status_overridden_by` bigint unsigned,
	`attachments_purged_at` timestamp,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `case_closures_id` PRIMARY KEY(`id`),
	CONSTRAINT `case_closures_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `electrical_metric_histories` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`metric_type` varchar(32) NOT NULL,
	`record_id` bigint unsigned NOT NULL,
	`record_date` date NOT NULL,
	`operation` enum('created','updated') NOT NULL,
	`values` json NOT NULL,
	`filled_by` bigint unsigned,
	`filled_by_name` varchar(255),
	`filled_by_email` varchar(255),
	`ip_address` varchar(45),
	`user_agent` varchar(255),
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `electrical_metric_histories_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `electrical_ponds` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`date` date NOT NULL,
	`water_level` decimal(6,2) NOT NULL,
	`replenished` boolean NOT NULL DEFAULT false,
	`notes` text,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `electrical_ponds_id` PRIMARY KEY(`id`),
	CONSTRAINT `electrical_ponds_date_unique` UNIQUE(`date`)
);
--> statement-breakpoint
CREATE TABLE `electrical_power_usages` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`date` date NOT NULL,
	`kwh` decimal(12,2) NOT NULL,
	`notes` text,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `electrical_power_usages_id` PRIMARY KEY(`id`),
	CONSTRAINT `electrical_power_usages_date_unique` UNIQUE(`date`)
);
--> statement-breakpoint
CREATE TABLE `email_logs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`to` json NOT NULL,
	`subject` varchar(255) NOT NULL,
	`body` longtext NOT NULL,
	`attachments` json,
	`sent_by` bigint unsigned,
	`sent_at` datetime NOT NULL,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `email_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `security_door_confirms` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`venue_id` varchar(255) NOT NULL,
	`personnel_name` varchar(255) NOT NULL,
	`action` enum('open','close') NOT NULL,
	`approved` boolean NOT NULL DEFAULT true,
	`timestamp` datetime NOT NULL,
	`applicant_signature` longtext,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `security_door_confirms_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `security_handover_schedules` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`date` date NOT NULL,
	`data` json NOT NULL,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `security_handover_schedules_id` PRIMARY KEY(`id`),
	CONSTRAINT `security_handover_schedules_date_unique` UNIQUE(`date`)
);
--> statement-breakpoint
CREATE TABLE `security_personnel` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`venue_id` varchar(255) NOT NULL,
	`name` varchar(255) NOT NULL,
	`phone` varchar(20),
	`shift` varchar(255),
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `security_personnel_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `signatures` (
	`id` varchar(255) NOT NULL,
	`context` varchar(255),
	`application_id` bigint unsigned,
	`path` varchar(255) NOT NULL,
	`signed_by` bigint unsigned,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `signatures_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `uploaded_files` (
	`id` varchar(255) NOT NULL,
	`filename` varchar(255) NOT NULL,
	`mime_type` varchar(255) NOT NULL,
	`size` bigint unsigned NOT NULL,
	`path` varchar(255) NOT NULL,
	`uploaded_by` bigint unsigned,
	`uploaded_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `uploaded_files_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`account` varchar(255) NOT NULL,
	`email` varchar(255),
	`password` varchar(255) NOT NULL,
	`phone` varchar(20),
	`role` enum('applicant','operations_manager','operations_staff','venue_ops','security','electrical','business_staff','admin') NOT NULL DEFAULT 'applicant',
	`roles` json,
	`failed_login_attempts` tinyint unsigned NOT NULL DEFAULT 0,
	`locked_until` timestamp,
	`is_active` boolean NOT NULL DEFAULT true,
	`must_change_password` boolean NOT NULL DEFAULT false,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_account_unique` UNIQUE(`account`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `venue_equipment_items` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`source_venue_name` varchar(255) NOT NULL,
	`venue_ids` json,
	`equipment_name` varchar(255) NOT NULL,
	`dimensions` varchar(255),
	`quantity` int unsigned NOT NULL DEFAULT 0,
	`unit` varchar(32),
	`sort_order` int unsigned NOT NULL DEFAULT 0,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_equipment_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `venue_ops_charges` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`action` varchar(255) NOT NULL DEFAULT 'purchase',
	`quantity` int unsigned NOT NULL,
	`unit_price` int unsigned NOT NULL DEFAULT 500,
	`total` int unsigned NOT NULL,
	`timestamp` datetime,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_ops_charges_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `venue_ops_door_access_entries` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`venue_id` varchar(255) NOT NULL,
	`usage_date` date NOT NULL,
	`is_extra` boolean NOT NULL DEFAULT false,
	`actual_entry_date` date,
	`actual_entry_time` varchar(5),
	`actual_exit_date` date,
	`actual_exit_time` varchar(5),
	`not_entered` boolean NOT NULL DEFAULT false,
	`not_entered_reason` text,
	`applicant_signature` longtext,
	`venue_acceptance_signature` longtext,
	`applicant_signed_at` timestamp,
	`venue_acceptance_signed_at` timestamp,
	`not_entered_applicant_signature` longtext,
	`not_entered_venue_acceptance_signature` longtext,
	`not_entered_applicant_signed_at` timestamp,
	`not_entered_venue_acceptance_signed_at` timestamp,
	`created_by` bigint unsigned,
	`updated_by` bigint unsigned,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_ops_door_access_entries_id` PRIMARY KEY(`id`),
	CONSTRAINT `door_access_entries_app_venue_date_unique` UNIQUE(`application_id`,`venue_id`,`usage_date`)
);
--> statement-breakpoint
CREATE TABLE `venue_ops_handover_groups` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`handover_date` date NOT NULL,
	`title` varchar(255) NOT NULL,
	`created_by` bigint unsigned,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_ops_handover_groups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `venue_ops_handover_messages` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`venue_ops_handover_group_id` bigint unsigned NOT NULL,
	`message` text,
	`photo_file_ids` json,
	`created_by` bigint unsigned,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_ops_handover_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `venue_ops_handovers` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`venue_id` varchar(255),
	`mode` enum('handover','return') NOT NULL,
	`venue_items_confirmed` boolean NOT NULL DEFAULT false,
	`cleanup_confirmed` boolean NOT NULL DEFAULT false,
	`other_notes` text,
	`equipment_handover_sheet` json,
	`timestamp` datetime,
	`applicant_signature` longtext,
	`venue_ops_signature` longtext,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_ops_handovers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `venue_ops_meetings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`meeting_time` datetime NOT NULL,
	`operations_file_id` varchar(255),
	`created_by` bigint unsigned,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_ops_meetings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `venue_ops_powers` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`mode` enum('connect','disconnect','shared') NOT NULL,
	`electrician_name` varchar(255),
	`electrician_phone` varchar(20),
	`phase_r` int unsigned,
	`phase_s` int unsigned,
	`phase_t` int unsigned,
	`needs_24_hour` boolean NOT NULL DEFAULT false,
	`needs_outdoor` boolean NOT NULL DEFAULT false,
	`electrician_signature` longtext,
	`facility_signature` longtext,
	`applicant_signature` longtext,
	`management_signature` longtext,
	`signature_saved_at` json,
	`timestamp` datetime,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_ops_powers_id` PRIMARY KEY(`id`),
	CONSTRAINT `venue_ops_powers_application_id_mode_unique` UNIQUE(`application_id`,`mode`)
);
--> statement-breakpoint
CREATE TABLE `venue_ops_safeties` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`passed` boolean NOT NULL DEFAULT false,
	`failure_reasons` json,
	`reinspection_time` datetime,
	`other_notes` text,
	`applicant_signature` longtext,
	`timestamp` datetime,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_ops_safeties_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `venue_ops_schedules` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`date` date NOT NULL,
	`data` json NOT NULL,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_ops_schedules_id` PRIMARY KEY(`id`),
	CONSTRAINT `venue_ops_schedules_date_unique` UNIQUE(`date`)
);
--> statement-breakpoint
CREATE TABLE `venue_ops_violations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`application_id` bigint unsigned NOT NULL,
	`document_type` varchar(255) NOT NULL,
	`advisory_number` varchar(255),
	`contract_number` varchar(255),
	`issued_on` date NOT NULL,
	`improvement_deadline` date,
	`reason` text NOT NULL,
	`violation_items` json,
	`other_violation` text,
	`issued_by` varchar(255) NOT NULL,
	`description` text,
	`reinspection_person` varchar(255),
	`representative` varchar(255),
	`operations_initial_reviewer` varchar(255),
	`signatures` json,
	`signature_saved` json,
	`signature_saved_at` json,
	`penalty_amount` bigint unsigned,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_ops_violations_id` PRIMARY KEY(`id`),
	CONSTRAINT `venue_ops_violations_advisory_number_unique` UNIQUE(`advisory_number`),
	CONSTRAINT `venue_ops_violations_contract_number_unique` UNIQUE(`contract_number`)
);
--> statement-breakpoint
CREATE TABLE `venue_power_supplies` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`venue_id` varchar(255) NOT NULL,
	`source_key` varchar(80) NOT NULL,
	`source_venue_name` varchar(255) NOT NULL,
	`equipment_type` varchar(40) NOT NULL,
	`equipment_name` varchar(255) NOT NULL,
	`supply_label` varchar(255) NOT NULL,
	`voltage` varchar(255),
	`specification` varchar(255),
	`max_available_power` varchar(255),
	`connector` varchar(255),
	`dimensions` varchar(255),
	`notes` text,
	`source_document` varchar(255) NOT NULL,
	`source_page` smallint unsigned NOT NULL,
	`sort_order` int unsigned NOT NULL DEFAULT 0,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `venue_power_supplies_id` PRIMARY KEY(`id`),
	CONSTRAINT `venue_power_supplies_venue_id_source_key_unique` UNIQUE(`venue_id`,`source_key`)
);
--> statement-breakpoint
CREATE TABLE `visitor_counts` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`date` date NOT NULL,
	`total_count` int unsigned NOT NULL,
	`notes` text,
	`created_at` timestamp,
	`updated_at` timestamp,
	CONSTRAINT `visitor_counts_id` PRIMARY KEY(`id`),
	CONSTRAINT `visitor_counts_date_unique` UNIQUE(`date`)
);
--> statement-breakpoint
ALTER TABLE `activity_anomalies` ADD CONSTRAINT `activity_anomalies_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `activity_anomalies` ADD CONSTRAINT `activity_anomalies_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `activity_anomaly_comments` ADD CONSTRAINT `activity_anomaly_comments_activity_anomaly_id_foreign` FOREIGN KEY (`activity_anomaly_id`) REFERENCES `activity_anomalies`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `activity_anomaly_comments` ADD CONSTRAINT `activity_anomaly_comments_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `activity_equipment_borrow_sheets` ADD CONSTRAINT `activity_equipment_borrow_sheets_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_activity_flows` ADD CONSTRAINT `application_activity_flows_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_assignments` ADD CONSTRAINT `application_assignments_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_assignments` ADD CONSTRAINT `application_assignments_assignee_id_foreign` FOREIGN KEY (`assignee_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_assignments` ADD CONSTRAINT `application_assignments_assigned_by_foreign` FOREIGN KEY (`assigned_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_basic_infos` ADD CONSTRAINT `application_basic_infos_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_electricities` ADD CONSTRAINT `application_electricities_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_faqs` ADD CONSTRAINT `application_faqs_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_fire_isolations` ADD CONSTRAINT `application_fire_isolations_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_fire_protections` ADD CONSTRAINT `application_fire_protections_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_inspections` ADD CONSTRAINT `application_inspections_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_insurances` ADD CONSTRAINT `application_insurances_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_outdoors` ADD CONSTRAINT `application_outdoors_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_personnels` ADD CONSTRAINT `application_personnels_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_regulations` ADD CONSTRAINT `application_regulations_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_rules` ADD CONSTRAINT `application_rules_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_vehicles` ADD CONSTRAINT `application_vehicles_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `application_venue_layouts` ADD CONSTRAINT `application_venue_layouts_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `applications` ADD CONSTRAINT `applications_applicant_id_foreign` FOREIGN KEY (`applicant_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `applications` ADD CONSTRAINT `applications_form_reopened_by_foreign` FOREIGN KEY (`form_reopened_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `applications` ADD CONSTRAINT `applications_coordination_meeting_set_by_foreign` FOREIGN KEY (`coordination_meeting_set_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `applications` ADD CONSTRAINT `applications_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `case_closure_approvals` ADD CONSTRAINT `case_closure_approvals_case_closure_id_foreign` FOREIGN KEY (`case_closure_id`) REFERENCES `case_closures`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `case_closures` ADD CONSTRAINT `case_closures_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `case_closures` ADD CONSTRAINT `case_closures_status_overridden_by_foreign` FOREIGN KEY (`status_overridden_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `electrical_metric_histories` ADD CONSTRAINT `electrical_metric_histories_filled_by_foreign` FOREIGN KEY (`filled_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `email_logs` ADD CONSTRAINT `email_logs_sent_by_foreign` FOREIGN KEY (`sent_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `signatures` ADD CONSTRAINT `signatures_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `signatures` ADD CONSTRAINT `signatures_signed_by_foreign` FOREIGN KEY (`signed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `uploaded_files` ADD CONSTRAINT `uploaded_files_uploaded_by_foreign` FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_charges` ADD CONSTRAINT `venue_ops_charges_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_door_access_entries` ADD CONSTRAINT `venue_ops_door_access_entries_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_door_access_entries` ADD CONSTRAINT `venue_ops_door_access_entries_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_door_access_entries` ADD CONSTRAINT `venue_ops_door_access_entries_updated_by_foreign` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_handover_groups` ADD CONSTRAINT `venue_ops_handover_groups_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_handover_messages` ADD CONSTRAINT `venue_ops_handover_messages_venue_ops_handover_group_id_foreign` FOREIGN KEY (`venue_ops_handover_group_id`) REFERENCES `venue_ops_handover_groups`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_handover_messages` ADD CONSTRAINT `venue_ops_handover_messages_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_handovers` ADD CONSTRAINT `venue_ops_handovers_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_meetings` ADD CONSTRAINT `venue_ops_meetings_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_meetings` ADD CONSTRAINT `venue_ops_meetings_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_powers` ADD CONSTRAINT `venue_ops_powers_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_safeties` ADD CONSTRAINT `venue_ops_safeties_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `venue_ops_violations` ADD CONSTRAINT `venue_ops_violations_application_id_foreign` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
CREATE INDEX `activity_anomalies_application_id_occurred_on_index` ON `activity_anomalies` (`application_id`,`occurred_on`);--> statement-breakpoint
CREATE INDEX `activity_anomaly_comments_activity_anomaly_id_created_at_index` ON `activity_anomaly_comments` (`activity_anomaly_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `application_assignments_department_index` ON `application_assignments` (`department`);--> statement-breakpoint
CREATE INDEX `application_assignments_department_assignee_id_index` ON `application_assignments` (`department`,`assignee_id`);--> statement-breakpoint
CREATE INDEX `applications_status_index` ON `applications` (`status`);--> statement-breakpoint
CREATE INDEX `applications_applicant_id_status_index` ON `applications` (`applicant_id`,`status`);--> statement-breakpoint
CREATE INDEX `audit_logs_action_index` ON `audit_logs` (`action`);--> statement-breakpoint
CREATE INDEX `audit_logs_resource_index` ON `audit_logs` (`resource`);--> statement-breakpoint
CREATE INDEX `case_closures_status_index` ON `case_closures` (`status`);--> statement-breakpoint
CREATE INDEX `case_closures_attachments_purged_at_index` ON `case_closures` (`attachments_purged_at`);--> statement-breakpoint
CREATE INDEX `electrical_metric_histories_record_date_index` ON `electrical_metric_histories` (`record_date`);--> statement-breakpoint
CREATE INDEX `electrical_metric_histories_metric_type_record_id_index` ON `electrical_metric_histories` (`metric_type`,`record_id`);--> statement-breakpoint
CREATE INDEX `security_door_confirms_venue_id_index` ON `security_door_confirms` (`venue_id`);--> statement-breakpoint
CREATE INDEX `security_personnel_venue_id_index` ON `security_personnel` (`venue_id`);--> statement-breakpoint
CREATE INDEX `users_role_index` ON `users` (`role`);--> statement-breakpoint
CREATE INDEX `venue_equipment_items_source_venue_name_index` ON `venue_equipment_items` (`source_venue_name`);--> statement-breakpoint
CREATE INDEX `venue_equipment_items_sort_order_index` ON `venue_equipment_items` (`sort_order`);--> statement-breakpoint
CREATE INDEX `venue_ops_charges_application_id_action_index` ON `venue_ops_charges` (`application_id`,`action`);--> statement-breakpoint
CREATE INDEX `door_access_entries_app_date_idx` ON `venue_ops_door_access_entries` (`application_id`,`usage_date`);--> statement-breakpoint
CREATE INDEX `venue_ops_handover_groups_handover_date_index` ON `venue_ops_handover_groups` (`handover_date`);--> statement-breakpoint
CREATE INDEX `venue_ops_handover_groups_date_created_idx` ON `venue_ops_handover_groups` (`handover_date`,`created_at`);--> statement-breakpoint
CREATE INDEX `venue_ops_handover_messages_group_created_idx` ON `venue_ops_handover_messages` (`venue_ops_handover_group_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `venue_ops_handovers_venue_id_index` ON `venue_ops_handovers` (`venue_id`);--> statement-breakpoint
CREATE INDEX `venue_ops_handovers_application_id_mode_index` ON `venue_ops_handovers` (`application_id`,`mode`);--> statement-breakpoint
CREATE INDEX `venue_ops_meetings_operations_file_id_index` ON `venue_ops_meetings` (`operations_file_id`);--> statement-breakpoint
CREATE INDEX `venue_ops_meetings_application_id_created_at_index` ON `venue_ops_meetings` (`application_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `venue_ops_safeties_application_id_index` ON `venue_ops_safeties` (`application_id`);--> statement-breakpoint
CREATE INDEX `venue_ops_schedules_date_index` ON `venue_ops_schedules` (`date`);--> statement-breakpoint
CREATE INDEX `violations_app_type_date_idx` ON `venue_ops_violations` (`application_id`,`document_type`,`issued_on`);--> statement-breakpoint
CREATE INDEX `venue_power_supplies_venue_id_index` ON `venue_power_supplies` (`venue_id`);--> statement-breakpoint
CREATE INDEX `venue_power_supplies_venue_id_sort_order_index` ON `venue_power_supplies` (`venue_id`,`sort_order`);