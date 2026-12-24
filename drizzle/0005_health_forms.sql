CREATE TABLE `health_forms` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`patient_id` text NOT NULL,
	`date` text NOT NULL,
	`status` text NOT NULL,
	`draft_key` text,
	`questionnaire_version` integer NOT NULL,
	`answers` text NOT NULL,
	`reviewed_sections` text NOT NULL,
	`identity` text,
	`respondent_name` text,
	`respondent_relationship` text,
	`respondent_rg` text,
	`respondent_cpf` text,
	`previous_form_id` text,
	`source` text NOT NULL,
	`created_by` text NOT NULL,
	`completed_by` text,
	`completed_at` integer,
	`archived_on` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`patient_id`) REFERENCES `patients`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`previous_form_id`) REFERENCES `health_forms`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `health_forms_patient_idx` ON `health_forms` (`clinic_id`,`patient_id`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `health_forms_clinic_id_key` ON `health_forms` (`clinic_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `health_forms_draft_key` ON `health_forms` (`clinic_id`,`draft_key`);