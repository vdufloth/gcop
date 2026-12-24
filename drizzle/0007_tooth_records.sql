CREATE TABLE `tooth_records` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`patient_id` text NOT NULL,
	`date` text NOT NULL,
	`tooth` integer NOT NULL,
	`surfaces` text NOT NULL,
	`condition` text NOT NULL,
	`kind` text NOT NULL,
	`batch_id` text,
	`created_by` text NOT NULL,
	`voided_on` text,
	`voided_by` text,
	`open_batch_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`patient_id`) REFERENCES `patients`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `tooth_records_patient_idx` ON `tooth_records` (`clinic_id`,`patient_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `tooth_records_clinic_id_key` ON `tooth_records` (`clinic_id`,`id`);