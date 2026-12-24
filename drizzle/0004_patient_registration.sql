CREATE TABLE `patient_guardians` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`patient_id` text NOT NULL,
	`relationship` text NOT NULL,
	`name` text,
	`profession` text,
	`workplace` text,
	`cpf` text,
	`phone` text,
	`email` text,
	`is_contact` integer NOT NULL,
	`sort_order` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`patient_id`) REFERENCES `patients`(`clinic_id`,`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `patient_guardians_patient_idx` ON `patient_guardians` (`clinic_id`,`patient_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `patient_guardians_clinic_id_key` ON `patient_guardians` (`clinic_id`,`id`);--> statement-breakpoint
ALTER TABLE `patients` ADD `sex` text;--> statement-breakpoint
ALTER TABLE `patients` ADD `cpf` text;--> statement-breakpoint
ALTER TABLE `patients` ADD `address` text;--> statement-breakpoint
ALTER TABLE `patients` ADD `address_number` text;--> statement-breakpoint
ALTER TABLE `patients` ADD `district` text;--> statement-breakpoint
ALTER TABLE `patients` ADD `city` text;--> statement-breakpoint
ALTER TABLE `patients` ADD `zip_code` text;