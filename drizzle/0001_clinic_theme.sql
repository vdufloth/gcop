ALTER TABLE `clinics` ADD `theme` text DEFAULT 'lavanda' NOT NULL;--> statement-breakpoint
-- The logo's "version" becomes its public token: logos stored before this get a fresh random one (256 bits), so no older, partly time-based value ever works as a public address.
UPDATE `clinic_logos` SET `version` = lower(hex(randomblob(32)));--> statement-breakpoint
CREATE UNIQUE INDEX `clinic_logos_token_unique` ON `clinic_logos` (`version`);
