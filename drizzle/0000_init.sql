CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_user_id_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `clinic_logos` (
	`clinic_id` text PRIMARY KEY NOT NULL,
	`content_type` text NOT NULL,
	`bytes` blob NOT NULL,
	`byte_size` integer NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`version` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "clinic_logos_size_check" CHECK("clinic_logos"."byte_size" > 0 and "clinic_logos"."byte_size" <= 1048576 and "clinic_logos"."width" > 0 and "clinic_logos"."height" > 0)
);
--> statement-breakpoint
CREATE TABLE `clinics` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`time_zone` text NOT NULL,
	`tax_rate_bps` integer NOT NULL,
	`follow_up_alert_days` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "clinics_tax_rate_check" CHECK("clinics"."tax_rate_bps" >= 0 and "clinics"."tax_rate_bps" <= 10000),
	CONSTRAINT "clinics_follow_up_alert_check" CHECK("clinics"."follow_up_alert_days" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `clinics_slug_unique` ON `clinics` (`slug`);--> statement-breakpoint
CREATE TABLE `entries` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`kind` text NOT NULL,
	`date` text NOT NULL,
	`patient_id` text,
	`payer_id` text,
	`procedure_id` text,
	`description` text,
	`duration_minutes` integer,
	`partner_id` text,
	`amount_cents` integer NOT NULL,
	`has_invoice` integer NOT NULL,
	`tax_rate_bps` integer NOT NULL,
	`commission_rate_bps` integer NOT NULL,
	`material_cents` integer NOT NULL,
	`notes` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`patient_id`) REFERENCES `patients`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`payer_id`) REFERENCES `payers`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`procedure_id`) REFERENCES `procedures`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`partner_id`) REFERENCES `partners`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "entries_amount_check" CHECK("entries"."amount_cents" >= 0),
	CONSTRAINT "entries_material_check" CHECK("entries"."material_cents" >= 0),
	CONSTRAINT "entries_tax_rate_check" CHECK("entries"."tax_rate_bps" >= 0 and "entries"."tax_rate_bps" <= 10000),
	CONSTRAINT "entries_commission_rate_check" CHECK("entries"."commission_rate_bps" >= 0 and "entries"."commission_rate_bps" <= 10000),
	CONSTRAINT "entries_kind_check" CHECK(("entries"."kind" = 'appointment' and "entries"."patient_id" is not null and "entries"."payer_id" is null) or ("entries"."kind" = 'contract' and "entries"."payer_id" is not null and "entries"."patient_id" is null))
);
--> statement-breakpoint
CREATE INDEX `entries_clinic_date_idx` ON `entries` (`clinic_id`,`date`);--> statement-breakpoint
CREATE INDEX `entries_patient_idx` ON `entries` (`clinic_id`,`patient_id`);--> statement-breakpoint
CREATE INDEX `entries_payer_idx` ON `entries` (`clinic_id`,`payer_id`);--> statement-breakpoint
CREATE INDEX `entries_partner_idx` ON `entries` (`clinic_id`,`partner_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `entries_clinic_id_key` ON `entries` (`clinic_id`,`id`);--> statement-breakpoint
CREATE TABLE `fixed_cost_overrides` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`fixed_cost_id` text NOT NULL,
	`month` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`fixed_cost_id`) REFERENCES `fixed_costs`(`clinic_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "fixed_cost_overrides_amount_check" CHECK("fixed_cost_overrides"."amount_cents" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fixed_cost_overrides_cost_month_idx` ON `fixed_cost_overrides` (`fixed_cost_id`,`month`);--> statement-breakpoint
CREATE INDEX `fixed_cost_overrides_clinic_month_idx` ON `fixed_cost_overrides` (`clinic_id`,`month`);--> statement-breakpoint
CREATE TABLE `fixed_costs` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`description` text NOT NULL,
	`category` text,
	`default_cents` integer,
	`active_from` text,
	`active_until` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "fixed_costs_default_check" CHECK("fixed_costs"."default_cents" is null or "fixed_costs"."default_cents" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fixed_costs_clinic_id_key` ON `fixed_costs` (`clinic_id`,`id`);--> statement-breakpoint
CREATE TABLE `follow_ups` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`patient_id` text NOT NULL,
	`entry_id` text,
	`due_date` text,
	`status` text NOT NULL,
	`notes` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`patient_id`) REFERENCES `patients`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`entry_id`) REFERENCES `entries`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `follow_ups_clinic_status_idx` ON `follow_ups` (`clinic_id`,`status`,`due_date`);--> statement-breakpoint
CREATE INDEX `follow_ups_patient_idx` ON `follow_ups` (`clinic_id`,`patient_id`);--> statement-breakpoint
CREATE INDEX `follow_ups_entry_idx` ON `follow_ups` (`clinic_id`,`entry_id`);--> statement-breakpoint
CREATE TABLE `memberships` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `memberships_clinic_user_idx` ON `memberships` (`clinic_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `memberships_user_idx` ON `memberships` (`user_id`);--> statement-breakpoint
CREATE TABLE `partners` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`commission_rate_bps` integer NOT NULL,
	`active` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "partners_commission_rate_check" CHECK("partners"."commission_rate_bps" >= 0 and "partners"."commission_rate_bps" <= 10000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `partners_clinic_id_key` ON `partners` (`clinic_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `partners_clinic_name_key` ON `partners` (`clinic_id`,`name_key`);--> statement-breakpoint
CREATE TABLE `patients` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`name` text NOT NULL,
	`search_name` text NOT NULL,
	`birth_date` text,
	`guardian_name` text,
	`guardian_phone` text,
	`notes` text,
	`active` integer NOT NULL,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `patients_clinic_search_name_idx` ON `patients` (`clinic_id`,`search_name`);--> statement-breakpoint
CREATE UNIQUE INDEX `patients_clinic_id_key` ON `patients` (`clinic_id`,`id`);--> statement-breakpoint
CREATE TABLE `payers` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`notes` text,
	`active` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payers_clinic_id_key` ON `payers` (`clinic_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `payers_clinic_name_key` ON `payers` (`clinic_id`,`name_key`);--> statement-breakpoint
CREATE TABLE `payment_methods` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`sort_order` integer NOT NULL,
	`active` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payment_methods_clinic_id_key` ON `payment_methods` (`clinic_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `payment_methods_clinic_name_key` ON `payment_methods` (`clinic_id`,`name_key`);--> statement-breakpoint
CREATE TABLE `procedures` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`sort_order` integer NOT NULL,
	`active` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `procedures_clinic_id_key` ON `procedures` (`clinic_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `procedures_clinic_name_key` ON `procedures` (`clinic_id`,`name_key`);--> statement-breakpoint
CREATE TABLE `receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`entry_id` text NOT NULL,
	`date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`payment_method_id` text,
	`notes` text,
	`has_invoice` integer NOT NULL,
	`tax_rate_bps` integer NOT NULL,
	`commission_rate_bps` integer NOT NULL,
	`partner_id` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`entry_id`) REFERENCES `entries`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`payment_method_id`) REFERENCES `payment_methods`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`partner_id`) REFERENCES `partners`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "receipts_amount_check" CHECK("receipts"."amount_cents" >= 0),
	CONSTRAINT "receipts_tax_rate_check" CHECK("receipts"."tax_rate_bps" >= 0 and "receipts"."tax_rate_bps" <= 10000),
	CONSTRAINT "receipts_commission_rate_check" CHECK("receipts"."commission_rate_bps" >= 0 and "receipts"."commission_rate_bps" <= 10000)
);
--> statement-breakpoint
CREATE INDEX `receipts_clinic_date_idx` ON `receipts` (`clinic_id`,`date`);--> statement-breakpoint
CREATE INDEX `receipts_entry_idx` ON `receipts` (`clinic_id`,`entry_id`);--> statement-breakpoint
CREATE INDEX `receipts_partner_idx` ON `receipts` (`clinic_id`,`partner_id`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_user_id_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer NOT NULL,
	`image` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);