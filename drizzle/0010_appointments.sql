-- `entries` becomes `appointments`, and `entry_id`, `appointment_id`: names only, no row changes.
-- SQLite follows the new names in the foreign keys, the indexes and the checks by itself. It
-- cannot rename an index, so those are created again, nor a check: the four of this table keep
-- their old names (see `schema.ts`).
ALTER TABLE `entries` RENAME TO `appointments`;--> statement-breakpoint
ALTER TABLE `receipts` RENAME COLUMN `entry_id` TO `appointment_id`;--> statement-breakpoint
ALTER TABLE `invoices` RENAME COLUMN `entry_id` TO `appointment_id`;--> statement-breakpoint
ALTER TABLE `follow_ups` RENAME COLUMN `entry_id` TO `appointment_id`;--> statement-breakpoint
ALTER TABLE `clinical_notes` RENAME COLUMN `entry_id` TO `appointment_id`;--> statement-breakpoint
DROP INDEX `clinical_notes_entry_key`;--> statement-breakpoint
CREATE UNIQUE INDEX `clinical_notes_appointment_key` ON `clinical_notes` (`clinic_id`,`appointment_id`);--> statement-breakpoint
DROP INDEX `entries_clinic_date_idx`;--> statement-breakpoint
CREATE INDEX `appointments_clinic_date_idx` ON `appointments` (`clinic_id`,`date`);--> statement-breakpoint
DROP INDEX `entries_patient_idx`;--> statement-breakpoint
CREATE INDEX `appointments_patient_idx` ON `appointments` (`clinic_id`,`patient_id`);--> statement-breakpoint
DROP INDEX `entries_partner_idx`;--> statement-breakpoint
CREATE INDEX `appointments_partner_idx` ON `appointments` (`clinic_id`,`partner_id`);--> statement-breakpoint
DROP INDEX `entries_clinic_id_key`;--> statement-breakpoint
CREATE UNIQUE INDEX `appointments_clinic_id_key` ON `appointments` (`clinic_id`,`id`);--> statement-breakpoint
DROP INDEX `follow_ups_entry_idx`;--> statement-breakpoint
CREATE INDEX `follow_ups_appointment_idx` ON `follow_ups` (`clinic_id`,`appointment_id`);--> statement-breakpoint
DROP INDEX `invoices_entry_idx`;--> statement-breakpoint
CREATE INDEX `invoices_appointment_idx` ON `invoices` (`clinic_id`,`appointment_id`);--> statement-breakpoint
DROP INDEX `receipts_entry_idx`;--> statement-breakpoint
CREATE INDEX `receipts_appointment_idx` ON `receipts` (`clinic_id`,`appointment_id`);
