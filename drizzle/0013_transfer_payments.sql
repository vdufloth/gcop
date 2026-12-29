CREATE TABLE `transfer_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`partner_id` text NOT NULL,
	`month` text NOT NULL,
	`paid_date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`partner_id`) REFERENCES `partners`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "transfer_payments_amount_check" CHECK("transfer_payments"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE INDEX `transfer_payments_clinic_month_idx` ON `transfer_payments` (`clinic_id`,`month`);--> statement-breakpoint
CREATE INDEX `transfer_payments_clinic_paid_idx` ON `transfer_payments` (`clinic_id`,`paid_date`);--> statement-breakpoint
CREATE UNIQUE INDEX `transfer_payments_partner_month_key` ON `transfer_payments` (`clinic_id`,`partner_id`,`month`);--> statement-breakpoint
ALTER TABLE `clinics` ADD `transfer_due_day` integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE `clinics` ADD `past_transfers_marked` integer DEFAULT false NOT NULL;