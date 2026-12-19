ALTER TABLE `patients` ADD `search_name` text NOT NULL;--> statement-breakpoint
CREATE INDEX `patients_clinic_search_name_idx` ON `patients` (`clinic_id`,`search_name`);