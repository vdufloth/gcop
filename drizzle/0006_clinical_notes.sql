CREATE TABLE `clinical_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`patient_id` text NOT NULL,
	`entry_id` text,
	`complements_id` text,
	`date` text NOT NULL,
	`written_on` text NOT NULL,
	`text` text NOT NULL,
	`created_by` text NOT NULL,
	`updated_by` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`patient_id`) REFERENCES `patients`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`entry_id`) REFERENCES `entries`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`complements_id`) REFERENCES `clinical_notes`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `clinical_notes_patient_idx` ON `clinical_notes` (`clinic_id`,`patient_id`);--> statement-breakpoint
CREATE INDEX `clinical_notes_complements_idx` ON `clinical_notes` (`clinic_id`,`complements_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `clinical_notes_clinic_id_key` ON `clinical_notes` (`clinic_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `clinical_notes_entry_key` ON `clinical_notes` (`clinic_id`,`entry_id`);